import { Command } from 'commander'
import { writeFileSync, existsSync, readFileSync } from 'fs'
import { join } from 'path'
import { homedir } from 'os'
import { readMarkdownFile, readConfig } from '../storage/files.js'
import {
  getPersonaPath,
  getSkillsPath,
  getPreferencesPath,
  getHobbiesPath,
  getNull0Dir,
  getTonePath,
  getSafeguardsPath,
  getDecisionsPath,
  getGlobalKnowledgePath
} from '../storage/paths.js'
import { getGeminiKey } from '../auth/keychain.js'

const MINDMAP_PATH = join(getNull0Dir(), 'mindmap.json')

export interface MindMapNode {
  id: string
  label: string
  category: 'root' | 'context' | 'item' | 'tag'
  description?: string
}

export interface MindMapEdge {
  source: string
  target: string
}

export interface MindMap {
  generatedAt: string
  nodes: MindMapNode[]
  edges: MindMapEdge[]
}

async function readAllContext(): Promise<Record<string, string>> {
  const [persona, skills, preferences, hobbies, tone, safeguards, decisions, globalMemory] =
    await Promise.all([
      readMarkdownFile(getPersonaPath()),
      readMarkdownFile(getSkillsPath()),
      readMarkdownFile(getPreferencesPath()),
      readMarkdownFile(getHobbiesPath()),
      readMarkdownFile(getTonePath()),
      readMarkdownFile(getSafeguardsPath()),
      readMarkdownFile(getDecisionsPath()),
      readMarkdownFile(getGlobalKnowledgePath())
    ])

  return { persona, skills, preferences, hobbies, tone, safeguards, decisions, globalMemory }
}

function buildGraphPrompt(context: Record<string, string>): string {
  const sections = Object.entries(context)
    .filter(([, v]) => v.trim())
    .map(([key, value]) => `=== ${key} ===\n${value}`)
    .join('\n\n')

  return `You are analyzing a user's personal context stored by an AI memory system. Based on the context below, generate a mind map graph as a JSON structure.

RULES:
- Create a central "root" node representing the user
- Create category nodes for each non-empty context file (persona, skills, preferences, hobbies, tone, safeguards, decisions, globalMemory)
- Extract specific items, concepts, and themes from each category as child nodes
- Add "tag" nodes for cross-cutting themes that appear in multiple categories (e.g. "coding", "communication style")
- Connect tags to all related item nodes they apply to
- Every category node connects to root
- Every item node connects to its category
- Node IDs must be unique strings (use slugified labels with category prefix)
- Keep labels concise (2-5 words max)
- Limit to ~40-60 nodes total for readability

CONTEXT:
${sections}

Return ONLY a valid JSON object with this exact shape:
{
  "nodes": [
    { "id": "root", "label": "You", "category": "root", "description": "Your digital twin" },
    { "id": "ctx-persona", "label": "Identity", "category": "context", "description": "..." },
    { "id": "item-persona-1", "label": "...", "category": "item", "description": "..." }
  ],
  "edges": [
    { "source": "root", "target": "ctx-persona" },
    { "source": "ctx-persona", "target": "item-persona-1" }
  ]
}

Do not include any text outside the JSON.`
}

async function generateGraphViaGemini(context: Record<string, string>): Promise<{ nodes: MindMapNode[]; edges: MindMapEdge[] }> {
  const apiKey = await getGeminiKey()
  if (!apiKey) {
    throw new Error('Gemini API key not found. Run `null0 init` to configure.')
  }

  const prompt = buildGraphPrompt(context)

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }]
      })
    }
  )

  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(payload?.error?.message || 'Gemini request failed')
  }

  const parts = payload?.candidates?.[0]?.content?.parts ?? []
  const text = parts.map((p: any) => p?.text ?? '').join('').trim()
  if (!text) {
    throw new Error('Gemini returned no content')
  }

  // Extract JSON from response (may be wrapped in markdown code blocks)
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (!jsonMatch) {
    throw new Error('Could not parse graph JSON from Gemini response')
  }

  const graph = JSON.parse(jsonMatch[0])
  return { nodes: graph.nodes || [], edges: graph.edges || [] }
}

function buildFallbackGraph(context: Record<string, string>): { nodes: MindMapNode[]; edges: MindMapEdge[] } {
  const nodes: MindMapNode[] = [{ id: 'root', label: 'You', category: 'root', description: 'Your digital twin' }]
  const edges: MindMapEdge[] = []

  const categoryMap: Record<string, { label: string; description: string }> = {
    persona: { label: 'Identity', description: 'Who you are' },
    skills: { label: 'Skills', description: 'Technical skills' },
    preferences: { label: 'Preferences', description: 'How you like things done' },
    hobbies: { label: 'Hobbies', description: 'Interests and activities' },
    tone: { label: 'Writing Style', description: 'Communication patterns' },
    safeguards: { label: 'Boundaries', description: 'Values and limits' },
    decisions: { label: 'Decisions', description: 'Decision-making patterns' },
    globalMemory: { label: 'Memories', description: 'General knowledge' }
  }

  for (const [key, value] of Object.entries(context)) {
    if (!value.trim()) continue

    const meta = categoryMap[key] || { label: key, description: key }
    const catId = `ctx-${key}`
    nodes.push({ id: catId, label: meta.label, category: 'context', description: meta.description })
    edges.push({ source: 'root', target: catId })

    // Parse bullet points from markdown as child items
    const lines = value.split('\n').filter(l => l.match(/^[-*]\s+/) || l.match(/^-\s+/))
    lines.slice(0, 6).forEach((line, i) => {
      const text = line.replace(/^[-*]\s+/, '').replace(/\(added \d{4}-\d{2}-\d{2}\)/, '').trim()
      if (!text) return
      const itemId = `item-${key}-${i}`
      nodes.push({ id: itemId, label: text.slice(0, 40), category: 'item', description: text })
      edges.push({ source: catId, target: itemId })
    })
  }

  return { nodes, edges }
}

export async function generateMindMap(): Promise<MindMap> {
  const context = await readAllContext()
  const hasAnyContent = Object.values(context).some(v => v.trim())

  if (!hasAnyContent) {
    return {
      generatedAt: new Date().toISOString(),
      nodes: [{ id: 'root', label: 'You', category: 'root', description: 'Run `null0 init` to populate your context' }],
      edges: []
    }
  }

  let graph: { nodes: MindMapNode[]; edges: MindMapEdge[] }
  try {
    graph = await generateGraphViaGemini(context)
  } catch (err) {
    console.error(`  AI graph generation failed (${err instanceof Error ? err.message : err}), using fallback`)
    graph = buildFallbackGraph(context)
  }

  return {
    generatedAt: new Date().toISOString(),
    nodes: graph.nodes,
    edges: graph.edges
  }
}

function renderHTML(mindmap: MindMap): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>null0 Mind Map</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { background: #0f1117; color: #e2e8f0; font-family: 'Inter', system-ui, sans-serif; overflow: hidden; height: 100vh; width: 100vw; }

  #canvas { width: 100%; height: 100%; position: relative; }
  #graph { position: absolute; top: 0; left: 0; transform-origin: 0 0; }

  .node {
    position: absolute;
    border-radius: 10px;
    padding: 8px 14px;
    font-size: 13px;
    font-weight: 500;
    white-space: nowrap;
    cursor: grab;
    user-select: none;
    box-shadow: 0 2px 12px rgba(0,0,0,0.35);
    transition: box-shadow 0.15s, transform 0.15s;
    z-index: 2;
  }
  .node:hover { box-shadow: 0 4px 20px rgba(0,0,0,0.5); transform: scale(1.05); z-index: 10; }
  .node:active { cursor: grabbing; }

  .node.root { background: linear-gradient(135deg, #6366f1, #8b5cf6); color: #fff; font-size: 16px; font-weight: 700; padding: 12px 24px; border-radius: 14px; border: 2px solid #a78bfa; }
  .node.context { background: linear-gradient(135deg, #1e293b, #2d3a4f); color: #a5b4fc; border: 1px solid #3730a3; }
  .node.item { background: linear-gradient(135deg, #1a1f2e, #252b3b); color: #cbd5e1; border: 1px solid #374151; }
  .node.tag { background: linear-gradient(135deg, #14532d, #1e3a2f); color: #86efac; border: 1px solid #166534; font-style: italic; }

  #tooltip {
    position: fixed;
    background: #1e293b;
    color: #cbd5e1;
    border: 1px solid #374151;
    border-radius: 8px;
    padding: 8px 12px;
    font-size: 12px;
    max-width: 220px;
    pointer-events: none;
    opacity: 0;
    transition: opacity 0.15s;
    z-index: 100;
    white-space: normal;
    line-height: 1.4;
  }

  #toolbar {
    position: fixed;
    top: 16px;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    gap: 8px;
    background: rgba(15,17,23,0.85);
    backdrop-filter: blur(12px);
    border: 1px solid #2d3748;
    border-radius: 12px;
    padding: 8px 12px;
    z-index: 50;
    align-items: center;
  }
  .toolbar-btn {
    background: #1e293b;
    border: 1px solid #374151;
    color: #cbd5e1;
    border-radius: 8px;
    padding: 6px 14px;
    font-size: 13px;
    cursor: pointer;
    transition: background 0.15s;
  }
  .toolbar-btn:hover { background: #2d3a4f; }
  .toolbar-label { color: #64748b; font-size: 12px; margin-left: 8px; }

  #legend {
    position: fixed;
    bottom: 20px;
    right: 20px;
    background: rgba(15,17,23,0.85);
    backdrop-filter: blur(12px);
    border: 1px solid #2d3748;
    border-radius: 12px;
    padding: 12px 16px;
    z-index: 50;
    font-size: 12px;
  }
  .legend-item { display: flex; align-items: center; gap: 8px; margin: 4px 0; }
  .legend-dot { width: 12px; height: 12px; border-radius: 3px; }
  .legend-dot.root { background: #6366f1; }
  .legend-dot.context { background: #a5b4fc; }
  .legend-dot.item { background: #64748b; }
  .legend-dot.tag { background: #86efac; }

  svg.edges { position: absolute; top: 0; left: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
  svg.edges line { stroke: #3b4260; stroke-width: 1.5; }
  svg.edges line.tag-edge { stroke: #2d5016; stroke-width: 1; stroke-dasharray: 4 3; }

  #generated-at { position: fixed; bottom: 16px; left: 20px; color: #4a5568; font-size: 11px; z-index: 50; }
</style>
</head>
<body>
<div id="toolbar">
  <button class="toolbar-btn" onclick="zoomIn()">+</button>
  <button class="toolbar-btn" onclick="zoomOut()">−</button>
  <button class="toolbar-btn" onclick="resetView()">Reset</button>
  <span class="toolbar-label">null0 Mind Map</span>
</div>
<div id="canvas">
  <svg class="edges" id="edgesSvg"></svg>
  <div id="graph"></div>
</div>
<div id="tooltip"></div>
<div id="legend">
  <div class="legend-item"><div class="legend-dot root"></div> You</div>
  <div class="legend-item"><div class="legend-dot context"></div> Category</div>
  <div class="legend-item"><div class="legend-dot item"></div> Detail</div>
  <div class="legend-item"><div class="legend-dot tag"></div> Theme</div>
</div>
<div id="generated-at">Generated: ${new Date().toLocaleString()}</div>

<script>
const DATA = ${JSON.stringify({ nodes: mindmap.nodes, edges: mindmap.edges })};

const graph = document.getElementById('graph');
const canvas = document.getElementById('canvas');
const edgesSvg = document.getElementById('edgesSvg');
const tooltip = document.getElementById('tooltip');

let scale = 1;
let panX = 0, panY = 0;
let isPanning = false;
let panStartX = 0, panStartY = 0;
let panStartPanX = 0, panStartPanY = 0;

const nodePositions = {};
const nodeElements = {};

// Force-directed layout (simple spring simulation)
function initPositions() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  DATA.nodes.forEach((n, i) => {
    if (n.category === 'root') {
      nodePositions[n.id] = { x: w / 2 - 60, y: h / 2 - 20 };
    } else {
      const angle = (i / DATA.nodes.length) * Math.PI * 2;
      const radius = n.category === 'context' ? 180 : n.category === 'tag' ? 320 : 280;
      nodePositions[n.id] = { x: w / 2 + Math.cos(angle) * radius, y: h / 2 + Math.sin(angle) * radius };
    }
  });
}

function simulateLayout() {
  const iterations = 120;
  const repulsion = 1800;
  const attraction = 0.025;
  const damping = 0.92;
  const w = window.innerWidth;
  const h = window.innerHeight;

  const vel = {};
  DATA.nodes.forEach(n => { vel[n.id] = { x: 0, y: 0 }; });

  for (let iter = 0; iter < iterations; iter++) {
    // Repulsion between all pairs
    for (let i = 0; i < DATA.nodes.length; i++) {
      for (let j = i + 1; j < DATA.nodes.length; j++) {
        const a = DATA.nodes[i], b = DATA.nodes[j];
        const dx = nodePositions[a.id].x - nodePositions[b.id].x;
        const dy = nodePositions[a.id].y - nodePositions[b.id].y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const force = repulsion / (dist * dist);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        vel[a.id].x += fx; vel[a.id].y += fy;
        vel[b.id].x -= fx; vel[b.id].y -= fy;
      }
    }

    // Attraction along edges
    DATA.edges.forEach(e => {
      if (!nodePositions[e.source] || !nodePositions[e.target]) return;
      const dx = nodePositions[e.target].x - nodePositions[e.source].x;
      const dy = nodePositions[e.target].y - nodePositions[e.source].y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = dist * attraction;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      vel[e.source].x += fx; vel[e.source].y += fy;
      vel[e.target].x -= fx; vel[e.target].y -= fy;
    });

    // Pin root node to center
    vel['root'] = { x: 0, y: 0 };

    // Apply velocities
    DATA.nodes.forEach(n => {
      if (n.id === 'root') return;
      vel[n.id].x *= damping;
      vel[n.id].y *= damping;
      nodePositions[n.id].x += vel[n.id].x;
      nodePositions[n.id].y += vel[n.id].y;
    });
  }
}

function renderNodes() {
  graph.innerHTML = '';
  DATA.nodes.forEach(n => {
    const el = document.createElement('div');
    el.className = 'node ' + n.category;
    el.textContent = n.label;
    el.dataset.id = n.id;
    const pos = nodePositions[n.id];
    el.style.left = pos.x + 'px';
    el.style.top = pos.y + 'px';

    // Tooltip on hover
    el.addEventListener('mouseenter', (e) => {
      if (n.description) {
        tooltip.textContent = n.description;
        tooltip.style.opacity = '1';
      }
    });
    el.addEventListener('mousemove', (e) => {
      tooltip.style.left = (e.clientX + 14) + 'px';
      tooltip.style.top = (e.clientY - 10) + 'px';
    });
    el.addEventListener('mouseleave', () => { tooltip.style.opacity = '0'; });

    // Drag
    el.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      const startX = e.clientX / scale - nodePositions[n.id].x;
      const startY = e.clientY / scale - nodePositions[n.id].y;
      const onMove = (ev) => {
        nodePositions[n.id].x = ev.clientX / scale - startX;
        nodePositions[n.id].y = ev.clientY / scale - startY;
        el.style.left = nodePositions[n.id].x + 'px';
        el.style.top = nodePositions[n.id].y + 'px';
        drawEdges();
      };
      const onUp = () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });

    graph.appendChild(el);
    nodeElements[n.id] = el;
  });
}

// Build a set of tag edges for dashed rendering
const tagIds = new Set(DATA.nodes.filter(n => n.category === 'tag').map(n => n.id));

function drawEdges() {
  const w = canvas.offsetWidth;
  const h = canvas.offsetHeight;
  edgesSvg.setAttribute('width', w);
  edgesSvg.setAttribute('height', h);
  edgesSvg.innerHTML = '';

  DATA.edges.forEach(e => {
    const src = nodePositions[e.source];
    const tgt = nodePositions[e.target];
    if (!src || !tgt) return;
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    const srcEl = nodeElements[e.source];
    const tgtEl = nodeElements[e.target];
    const sx = src.x + (srcEl ? srcEl.offsetWidth / 2 : 30);
    const sy = src.y + (srcEl ? srcEl.offsetHeight / 2 : 15);
    const tx = tgt.x + (tgtEl ? tgtEl.offsetWidth / 2 : 30);
    const ty = tgt.y + (tgtEl ? tgtEl.offsetHeight / 2 : 15);
    line.setAttribute('x1', sx); line.setAttribute('y1', sy);
    line.setAttribute('x2', tx); line.setAttribute('y2', ty);
    if (tagIds.has(e.source) || tagIds.has(e.target)) line.classList.add('tag-edge');
    edgesSvg.appendChild(line);
  });
}

// Pan canvas
canvas.addEventListener('mousedown', (e) => {
  if (e.target !== canvas && e.target !== edgesSvg) return;
  isPanning = true;
  panStartX = e.clientX; panStartY = e.clientY;
  panStartPanX = panX; panStartPanY = panY;
  canvas.style.cursor = 'grabbing';
});
document.addEventListener('mousemove', (e) => {
  if (!isPanning) return;
  panX = panStartPanX + (e.clientX - panStartX);
  panY = panStartPanY + (e.clientY - panStartY);
  applyTransform();
});
document.addEventListener('mouseup', () => { isPanning = false; canvas.style.cursor = 'default'; });

// Zoom via scroll
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.1 : 0.9;
  scale = Math.max(0.3, Math.min(3, scale * factor));
  applyTransform();
}, { passive: false });

function applyTransform() {
  graph.style.transform = \`translate(\${panX}px, \${panY}px) scale(\${scale})\`;
  edgesSvg.style.transform = \`translate(\${panX}px, \${panY}px) scale(\${scale})\`;
}

function zoomIn() { scale = Math.min(3, scale * 1.2); applyTransform(); }
function zoomOut() { scale = Math.max(0.3, scale * 0.83); applyTransform(); }
function resetView() { scale = 1; panX = 0; panY = 0; applyTransform(); }

// Init
initPositions();
simulateLayout();
renderNodes();
requestAnimationFrame(drawEdges);
window.addEventListener('resize', drawEdges);
</script>
</body>
</html>`
}

export const visualizeCommand = new Command()
  .name('visualize')
  .description('Generate and open an interactive mind map of your context')
  .action(async () => {
    console.log('  Generating mind map...')

    try {
      const mindmap = await generateMindMap()

      // Save graph state
      writeFileSync(MINDMAP_PATH, JSON.stringify(mindmap, null, 2), { mode: 0o600 })

      // Render and save HTML
      const htmlPath = join(getNull0Dir(), 'mindmap.html')
      const html = renderHTML(mindmap)
      writeFileSync(htmlPath, html, { mode: 0o600 })

      console.log(`  Saved ${mindmap.nodes.length} nodes, ${mindmap.edges.length} edges`)
      console.log(`  Opening mind map...`)

      // Open in browser
      const { default: open } = await import('open')
      await open(htmlPath)
    } catch (err) {
      console.error('  Failed to generate mind map:', err instanceof Error ? err.message : err)
      process.exit(1)
    }
  })
