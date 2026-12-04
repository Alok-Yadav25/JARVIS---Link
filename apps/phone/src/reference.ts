// The supplied video is a design reference, not evidence of actual laptop execution.
export const reference = {
  name: "Roobinium,",
  headline: ["What are we", "building today?"],
  placeholder: "Ask AI a question or describe your idea",
  model: "Opus 4.8",
  suggestions: [
    "Deploy autonomous agent",
    "Optimize gas for ZK-proofs",
    "Audit DeFi protocols",
  ],
  transcript:
    "Deploy an autonomous AI agent to monitor liquidity pools. Make it a tactical trading bot.",
  messages: [
    {
      role: "user",
      text: "Deploy an autonomous AI agent to monitor liquidity pools",
    },
    {
      role: "assistant",
      text: "Deployed AlphaRaptor.sh to your agent network. The automation loop is active. Need to configure risk mitigation parameters?",
    },
    { role: "user", text: "Show me the active core parameters." },
    { role: "assistant", text: "Core agent parameters initialized." },
  ],
} as const;
