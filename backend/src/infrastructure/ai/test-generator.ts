export type GenerateTestsInput = {
  workspace: string;
  filePath: string;
};

export interface TestGenerator {
  generate(input: GenerateTestsInput): Promise<void>;
}
