"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { MainLink } from "@/components/shared/main-link";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { FileRecord } from "@/hooks/use-file-list";
import { useSpaceFiles } from "@/hooks/use-file-upload";
import type { SpaceError } from "@/hooks/use-space";
import { MAX_FILENAME_LENGTH } from "@/lib/constants";
import { splitFilename, withBaseName } from "@/lib/filename";
import { renameFileSchema } from "@/lib/schemas/file.schema";

interface RenameFileDialogProps {
  spaceName: string;
  file: FileRecord | null;
  open: boolean;
  onClose: () => void;
}

export function RenameFileDialog({ spaceName, file, open, onClose }: RenameFileDialogProps) {
  const { renameFile } = useSpaceFiles(spaceName);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !renameFile.isPending && onClose()}
      onOpenChangeComplete={(isOpen) => !isOpen && renameFile.reset()}
    >
      <DialogContent className="sm:max-w-sm">
        {file && (
          <RenameFileForm
            filename={file.filename}
            error={renameFile.error as SpaceError | null}
            saving={renameFile.isPending || renameFile.isSuccess}
            onSubmit={(name) => renameFile.mutate({ fileId: file.id, name }, { onSuccess: onClose })}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface RenameFileFormProps {
  filename: string;
  error: SpaceError | null;
  saving: boolean;
  onSubmit: (name: string) => void;
}

function RenameFileForm({ filename, error, saving, onSubmit }: RenameFileFormProps) {
  const [original] = useState(filename);
  const { base, extension } = splitFilename(original);
  const [name, setName] = useState(base);
  const parsed = renameFileSchema.safeParse({ name });
  const invalidMessage = name.trim() && !parsed.success ? parsed.error.issues[0].message : null;
  const changed = parsed.success && withBaseName(original, parsed.data.name) !== original;
  const message = invalidMessage ?? error?.message;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (parsed.success && changed && !saving) onSubmit(parsed.data.name);
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Rename file</DialogTitle>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center rounded-md bg-surface-container-low pr-3 focus-within:ring-1 focus-within:ring-primary/30">
            <Input
              aria-label="File name"
              aria-invalid={Boolean(message)}
              value={name}
              maxLength={MAX_FILENAME_LENGTH - extension.length}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.target.select()}
              spellCheck={false}
              autoFocus
              className="h-10 flex-1 bg-transparent focus-visible:ring-0 aria-invalid:ring-0"
            />
            <span className="shrink-0 text-base text-muted-foreground md:text-sm">{extension}</span>
          </div>
          {message && (
            <p role="alert" className="text-xs text-destructive">
              {error?.requiresSignIn && !invalidMessage ? (
                <MainLink href="/login" target="_blank" className="underline underline-offset-2">
                  {message}
                </MainLink>
              ) : (
                message
              )}
            </p>
          )}
        </div>
        <Button type="submit" className="h-10 w-full" disabled={!changed || saving}>
          {saving && <Loader2 className="size-3.5 animate-spin" />}
          {saving ? "Saving..." : "Save"}
        </Button>
      </form>
    </>
  );
}
