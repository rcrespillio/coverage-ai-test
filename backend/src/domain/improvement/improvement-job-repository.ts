import { ImprovementJob } from './improvement-job';

export interface ImprovementJobRepository {
  list(): ImprovementJob[];
  findById(id: string): ImprovementJob | null;
  findInProgress(owner: string, name: string): ImprovementJob | null;
  save(job: ImprovementJob): void;
  delete(id: string): void;
  deleteFailed(): number;
  countInProgress(owner: string, name: string): number;
  claimNext(
    owner: string,
    name: string,
    maxInProgress?: number,
  ): ImprovementJob | null;
  failInterrupted(message: string): void;
}
