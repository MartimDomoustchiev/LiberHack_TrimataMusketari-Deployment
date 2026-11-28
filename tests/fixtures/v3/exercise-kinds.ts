import type { MatchQuestion, MultiQuestion, OrderQuestion, TaskQuestion, TypedQuestion } from "@/lib/contracts";

const question = { concept: "grid", explain: "Apply the lesson’s layout rules." };

export const multi: MultiQuestion = {
  ...question, id: "multi", kind: "multi", prompt: "Choose both valid display values.",
  options: ["grid", "underline", "flex", "justify"], correct: [0, 2],
};
export const order: OrderQuestion = {
  ...question, id: "order", kind: "order", prompt: "Order the layout steps.",
  items: ["Check the result", "Set up the grid", "Place items"], order: [1, 2, 0],
};
export const match: MatchQuestion = {
  ...question, id: "match", kind: "match", prompt: "Match each unit to its meaning.",
  left: ["rem", "vw", "ch"], right: ["Viewport width", "Character width", "Root font size"], pairs: [2, 0, 1],
};
export const typed: TypedQuestion = {
  ...question, id: "typed", kind: "typed", prompt: "Type the command to see the working tree status.",
  accepted: ["git status", "git status --short"], hint: "This is a Git command.",
};
export const task: TaskQuestion = {
  ...question, id: "task", kind: "task", prompt: "Write a two-column grid rule.",
  rubric: ["Uses Grid", "Defines two columns", "Uses equal widths", "Uses a one-rem gap"],
  starter: ".cards {\n\n}",
  modelAnswer: ".cards { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }",
};

export const addedKinds = [multi, order, match, typed, task];
