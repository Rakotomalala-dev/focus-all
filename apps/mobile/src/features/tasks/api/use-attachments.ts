import type { AttachmentUpload } from "@focus/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { attachmentRepository } from "../../../data/attachments/attachment-repository-instance";

export const taskAttachmentsKey = (taskId: string) =>
  ["tasks", taskId, "attachments"] as const;

export function useTaskAttachments(taskId: string) {
  return useQuery({
    queryKey: taskAttachmentsKey(taskId),
    queryFn: () => attachmentRepository.list(taskId),
  });
}

export function useAttachmentMutations(taskId: string) {
  const queryClient = useQueryClient();
  const invalidate = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: taskAttachmentsKey(taskId) });
  };

  const upload = useMutation({
    mutationFn: (input: AttachmentUpload) => attachmentRepository.upload(taskId, input),
    onSuccess: invalidate,
  });
  const remove = useMutation({
    mutationFn: (id: string) => attachmentRepository.remove(id),
    onSuccess: invalidate,
  });

  return { upload, remove };
}
