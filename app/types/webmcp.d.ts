// WebMCP as Chrome 160 ships it, limited to what this site uses:
// https://developer.chrome.com/docs/ai/webmcp/imperative-api

export {}

declare global {
  type ModelContextToolInput = Record<string, unknown>

  interface ModelContextToolAnnotations {
    readOnlyHint?: boolean
    untrustedContentHint?: boolean
    consequentialHint?: boolean
    /** For developer tooling; end-user agents may leave the tool out. */
    debugging?: boolean
  }

  interface ModelContextToolExecuteOptions {
    /** Aborts when the user or the agent cancels the call. */
    signal: AbortSignal
  }

  /** A tool as the page registers it. */
  interface ModelContextTool {
    name: string
    title?: string
    description: string
    inputSchema?: Record<string, unknown>
    outputSchema?: Record<string, unknown>
    annotations?: ModelContextToolAnnotations
    execute(input: ModelContextToolInput, options?: ModelContextToolExecuteOptions): Promise<unknown>
  }

  /** A tool as getTools() hands it back: readable, and run through executeTool(). */
  type ModelContextToolInfo = Pick<ModelContextTool, 'name' | 'title' | 'description'>

  interface ModelContext extends EventTarget {
    /** Resolves once the tool is discoverable; rejects on a duplicate name or an aborted signal. */
    registerTool(tool: ModelContextTool, options?: { signal?: AbortSignal; exposedTo?: string[] }): Promise<void>
    getTools(): Promise<ModelContextToolInfo[]>
    executeTool(tool: ModelContextToolInfo, input?: ModelContextToolInput): Promise<unknown>
    /** Chrome 160+: asks agents to hold off reading tools until the promise settles. */
    waitForToolsUntil?(pending: Promise<unknown>): void
  }

  interface Document {
    /** Present only where WebMCP is on: a flag today, an origin trial token in production. */
    modelContext?: ModelContext
  }
}
