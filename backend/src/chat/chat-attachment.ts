import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { ChatUpload } from './entities/chat-upload.entity';

export type OwnedChatAttachment = { file_url: string; file_name: string; file_size: number; mime_type: string };

/** Resolve metadata from owned uploads and preserve the requested order. */
export async function resolveChatAttachments(manager: EntityManager, owner: string, input: unknown): Promise<OwnedChatAttachment[]> {
  if (!Array.isArray(input) || input.length > 10) throw new BadRequestException('Provide at most 10 chat attachments');
  const urls = input.map(item => typeof item?.file_url === 'string' ? item.file_url.trim() : '');
  if (urls.some(url => !/^\/uploads\/chat\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(url) || url.includes('..')) || new Set(urls).size !== urls.length)
    throw new BadRequestException('Invalid or duplicate chat attachment');
  if (!urls.length) return [];
  const uploads = await manager.getRepository(ChatUpload).findBy({ owner_user_id: owner, file_url: In(urls) });
  const byUrl = new Map(uploads.map(upload => [upload.file_url, upload]));
  return urls.map(url => {
    const upload = byUrl.get(url);
    if (!upload) throw new NotFoundException('Chat upload not found');
    return { file_url: upload.file_url, file_name: upload.file_name, file_size: upload.file_size, mime_type: upload.mime_type };
  });
}
