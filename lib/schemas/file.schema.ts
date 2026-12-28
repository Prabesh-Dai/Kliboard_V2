import { z } from "zod";

const LINE_AND_DIRECTION_CONTROLS = /[\p{Cc}\u2028-\u202E\u2066-\u2069]/u;

export const renameFileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter a name")
    .refine((name) => !/[/\\]/.test(name), "A name can't contain / or \\")
    .refine((name) => !LINE_AND_DIRECTION_CONTROLS.test(name), "This name has characters that can't be used"),
});
