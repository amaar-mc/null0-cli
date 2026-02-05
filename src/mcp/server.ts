import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import {
  CallToolRequestSchema,
  ListToolsRequestSchema
} from '@modelcontextprotocol/sdk/types.js'
import { tools, type ToolName } from './tools.js'

export async function startMCPServer(): Promise<void> {
  const server = new Server(
    {
      name: 'null0',
      version: '0.1.0'
    },
    {
      capabilities: {
        tools: {}
      }
    }
  )

  // List available tools
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: Object.entries(tools).map(([name, tool]) => ({
      name,
      description: tool.description,
      inputSchema: {
        type: 'object' as const,
        properties: 'parameters' in tool ? tool.parameters : {},
        required: []
      }
    }))
  }))

  // Handle tool calls
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params
    const tool = tools[name as ToolName]

    if (!tool) {
      throw new Error(`Unknown tool: ${name}`)
    }

    try {
      const result = await tool.handler(args || {})
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(result, null, 2)
          }
        ]
      }
    } catch (error: any) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({ error: error.message }, null, 2)
          }
        ],
        isError: true
      }
    }
  })

  // Connect via stdio
  const transport = new StdioServerTransport()
  await server.connect(transport)

  // Log startup to stderr (stdout is used for MCP protocol)
  console.error('null0 MCP server started')
}
