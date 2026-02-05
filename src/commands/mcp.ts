import { Command } from 'commander'
import { startMCPServer } from '../mcp/server.js'

export const mcpCommand = new Command('mcp')
  .description('Start as MCP server for Claude Code integration')
  .action(async () => {
    try {
      await startMCPServer()
    } catch (error: any) {
      console.error('Failed to start MCP server:', error.message)
      process.exit(1)
    }
  })
