import { booleanReturn } from "./boolean-return.mjs";
import { redundantBranch } from "./redundant-branch.mjs";
import { unnecessaryElse } from "./unnecessary-else.mjs";

export const transformers = [booleanReturn, redundantBranch, unnecessaryElse];
