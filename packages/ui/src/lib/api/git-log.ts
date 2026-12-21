import { z } from 'zod';

export interface GitLogOptions {
  search?: string;
  author?: string;
  since?: string;
  maxCount?: number;
  from?: string;
  to?: string;
  file?: string;
  all?: boolean;
}

const gitLogEntrySchema = z.object({
  hash: z.string(),
  date: z.string(),
  message: z.string(),
  refs: z.string(),
  body: z.string(),
  rawMessage: z.string().optional(),
  author_name: z.string(),
  author_email: z.string(),
  filesChanged: z.number(),
  insertions: z.number(),
  deletions: z.number(),
  parents: z.array(z.string()),
});

export const gitLogSchema = z.object({
  all: z.array(gitLogEntrySchema),
  latest: gitLogEntrySchema.nullable(),
  total: z.number(),
});

export type GitLogEntry = z.infer<typeof gitLogEntrySchema>;
export type GitLogResponse = z.infer<typeof gitLogSchema>;
