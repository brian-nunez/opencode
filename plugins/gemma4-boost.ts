import { type Plugin, tool } from "@opencode-ai/plugin"
const OLLAMA_URL = "http://192.168.50.56:11434"
const FUNCTIONS_MODEL = "functiongemma:270m"
const TRANSLATE_MODEL = "translategemma:4b"

async function ollamaGenerate(model: string, prompt: string) {
  const res = await fetch(`${OLLAMA_URL}/api/generate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
    }),
  })
  if (!res.ok) {
    throw new Error(`Ollama request failed: ${res.status} ${await res.text()}`)
  }
  const data = await res.json()
  return data.response ?? JSON.stringify(data)
}
export const Gemma4BoostPlugin: Plugin = async ({ client }) => {
  await client.app.log({
    body: {
      service: "gemma4-boost",
      level: "info",
      message: "Gemma4 boost plugin loaded",
      extra: { FUNCTIONS_MODEL, TRANSLATE_MODEL, OLLAMA_URL },
    },
  })
  return {
    tool: {
      gemma_function_planner: tool({
        description:
          "Use functionsgemma to convert a user request into a structured tool/function plan before executing complex coding tasks.",
        args: {
          task: tool.schema.string().describe("The user request or task to plan"),
          context: tool.schema
            .string()
            .optional()
            .describe("Relevant project/file/context information"),
        },
        async execute(args) {
          return await ollamaGenerate(
            FUNCTIONS_MODEL,
            `You are a function-calling planner for opencode.
Return a concise JSON plan with:
- intent
- required_tools
- ordered_steps
- risks
- clarification_needed
Task:
${args.task}
Context:
${args.context ?? "None"}`
          )
        },
      }),
      gemma_translate: tool({
        description:
          "Use translate-gemma to translate, normalize, or rewrite unclear natural-language text before coding.",
        args: {
          text: tool.schema.string().describe("Text to translate or normalize"),
          target: tool.schema
            .string()
            .optional()
            .describe("Target language or style, default English"),
        },
        async execute(args) {
          return await ollamaGenerate(
            TRANSLATE_MODEL,
            `Translate or normalize the following text into ${args.target ?? "clear technical English"
            }.
Preserve technical terms, filenames, commands, code symbols, and exact identifiers.
Text:
${args.text}`
          )
        },
      }),
    },
    "experimental.session.compacting": async (_input, output) => {
      output.context.push(`
## Gemma4 Boost
When using Gemma models:
- Use gemma_function_planner before complex multi-step tool work.
- Use gemma_translate when the request is ambiguous, multilingual, or poorly structured.
- Preserve exact filenames, commands, symbols, ports, IPs, and user constraints.
`)
    },
  }
}
