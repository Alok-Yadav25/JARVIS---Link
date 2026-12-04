export const capabilities = [
  {
    title: "Write & create",
    description: "Draft, rewrite, translate, explain and plan.",
    prompt:
      "Help me draft a professional follow-up email. Ask me who it is for and what I want to say.",
  },
  {
    title: "Research & learn",
    description: "Search the web, compare sources, summarize documents.",
    prompt:
      "Research a topic for me using web search and include source links. Ask me which topic.",
  },
  {
    title: "Files & data",
    description:
      "Find files, inspect folders, summarize PDFs and analyze CSVs.",
    prompt:
      "Help me analyze a CSV from my allowed folders. Ask which file to use.",
  },
  {
    title: "Daily productivity",
    description: "Calculations, units, notes, reminders and new folders.",
    prompt:
      "Help me plan my day and create a short checklist. Ask what I need to get done.",
  },
];
export const liveSuggestions = [
  {
    title: "Summarize a document",
    prompt:
      "Help me summarize a document from my allowed folders. Ask me which file to use.",
  },
  { title: "Research an idea", prompt: capabilities[1].prompt },
  { title: "Plan my day", prompt: capabilities[3].prompt },
];
