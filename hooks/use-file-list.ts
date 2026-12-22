"use client";

import {
  queryOptions,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { filesQueryKey, toSpaceError, type SpaceError } from "@/hooks/use-space";
import { SIGNED_URL_TTL_SECONDS } from "@/lib/constants";

interface FileResponse {
  id: string;
  filename: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  signed_url: string | null;
  thumbnail_url: string | null;
}

export interface FileRecord extends FileResponse {
  urls_issued_at: number;
}

const URL_REUSE_MS = (SIGNED_URL_TTL_SECONDS / 2) * 1000;

// Every response carries newly signed URLs, and a new URL means a new download
function keepIssuedUrls(files: FileResponse[], previous: FileRecord[] = []): FileRecord[] {
  const known = new Map(previous.map((file) => [file.id, file]));
  const now = Date.now();

  return files.map((file) => {
    const last = known.get(file.id);
    if (!last?.signed_url || now - last.urls_issued_at >= URL_REUSE_MS) {
      return { ...file, urls_issued_at: now };
    }
    return {
      ...file,
      signed_url: last.signed_url,
      thumbnail_url: last.thumbnail_url,
      urls_issued_at: last.urls_issued_at,
    };
  });
}

export function filesQueryOptions(queryClient: QueryClient, spaceName: string) {
  const queryKey = filesQueryKey(spaceName);

  return queryOptions({
    queryKey,
    queryFn: async () => {
      const res = await fetch(`/api/spaces/${spaceName}/files`);
      if (!res.ok) throw await toSpaceError(res, "Failed to load files");
      const files = (await res.json()) as FileResponse[];
      return keepIssuedUrls(files, queryClient.getQueryData<FileRecord[]>(queryKey));
    },
    retry: (failureCount, error) => {
      const status = (error as SpaceError).status;
      if (status && status < 500) return false;
      return failureCount < 2;
    },
  });
}

export function useSpaceFileList(spaceName: string, options: { enabled: boolean }) {
  const queryClient = useQueryClient();

  return useQuery({
    ...filesQueryOptions(queryClient, spaceName),
    enabled: options.enabled,
  });
}
