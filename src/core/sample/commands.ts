import type { Clock, IdGen } from "../shared/ports";
import { sampleCompany } from "./model";
import type { SampleWriter } from "./ports";

/** Makes the sample distillery for someone to explore. Resolves with its company id. */
export class SeedSample {
  constructor(private readonly d: { writer: SampleWriter; ids: IdGen; clock: Clock }) {}

  async execute(input: { userId: string; userName: string }): Promise<string> {
    const company = sampleCompany({ ids: () => this.d.ids.next(), now: this.d.clock.now(), userId: input.userId, userName: input.userName });
    await this.d.writer.seed(company);
    return company.org.id;
  }
}
