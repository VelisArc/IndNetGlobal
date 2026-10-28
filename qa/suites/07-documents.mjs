import { PDF_MINIMAL, formFile, tag } from '../lib/fixtures.mjs';

export default {
  id: '07-documents',
  title: 'document upload, versions, download and compliance',
  async run(ctx) {
    let documentId = null;
    let checklistId = null;

    ctx.cleanup('delete QA document', async () => {
      if (documentId) await ctx.ws.del(`/private/documents/${documentId}`);
    });

    await ctx.test('upload PDF document', async () => {
      const form = formFile(PDF_MINIMAL, `${ctx.marker}-fixture.pdf`, 'application/pdf');
      form.append('name', tag(ctx.marker, 'QA Fixture'));
      form.append('type', 'other');
      form.append('description', 'QA automation fixture');

      const res = await ctx.ws.post('/private/documents/upload', undefined, { form });
      const body = ctx.data(res, 'upload document');
      documentId = body?.id;
      ctx.expect(!!documentId, 'document id missing', res);
      ctx.dbRow('documents', documentId);
    });

    await ctx.test('list and read document', async () => {
      const list = await ctx.ws.get('/private/documents');
      const body = ctx.data(list, 'document list');
      ctx.expect(
        Array.isArray(body) && body.some((item) => item.id === documentId),
        'uploaded document not listed',
        list,
      );
      const read = await ctx.ws.get(`/private/documents/${documentId}`);
      ctx.expectStatus(read, 200, 'read document');
    });

    await ctx.test('download document', async () => {
      const res = await ctx.ws.get(`/private/documents/${documentId}/download`, {
        headers: { accept: '*/*' },
      });
      ctx.expectStatus(res, 200, 'download document');
      ctx.expect(res.text.length > 0 || res.headers['content-length'], 'empty download', res);
    });

    await ctx.test('create and list document version', async () => {
      const create = await ctx.ws.post(`/private/documents/${documentId}/versions`, {
        url: `/uploads/documents/${ctx.marker}-v2.pdf`,
        file_size_mb: 0.1,
        notes: 'QA version 2',
      });
      ctx.expectStatus(create, [200, 201], 'create version');
      const versions = await ctx.ws.get(`/private/documents/${documentId}/versions`);
      const body = ctx.data(versions, 'versions');
      ctx.expect(Array.isArray(body) && body.length >= 1, 'versions missing', versions);
    });

    await ctx.test('scan document', async () => {
      const res = await ctx.ws.post(`/private/documents/${documentId}/scan`, {});
      ctx.expectStatus(res, [200, 201], 'scan');
    });

    await ctx.test('watermark configuration', async () => {
      const set = await ctx.ws.post(`/private/documents/${documentId}/watermark`, {
        text: 'QA CONFIDENTIAL',
        opacity: 0.2,
        position: 'center',
      });
      ctx.expectStatus(set, [200, 201], 'watermark');
      const url = await ctx.ws.get(`/private/documents/${documentId}/watermarked-url`);
      ctx.expectStatus(url, 200, 'watermarked url');
    });

    await ctx.test('expiring document list', async () => {
      const res = await ctx.ws.get('/private/documents/expiring', { query: { days: 365 } });
      ctx.expectStatus(res, 200, 'expiring documents');
    });

    await ctx.test('compliance checklist create/list', async () => {
      const create = await ctx.ws.post('/private/documents/compliance/checklists', {
        name: tag(ctx.marker, 'Checklist'),
        items: [
          { label: 'MTC attached', required: true },
          { label: 'Invoice signed', required: true },
        ],
      });
      const body = ctx.data(create, 'create checklist');
      checklistId = body?.id;
      ctx.expect(!!checklistId, 'checklist id missing', create);
      ctx.dbRow('compliance_checklists', checklistId);
      const list = await ctx.ws.get('/private/documents/compliance/checklists');
      ctx.expectStatus(list, 200, 'checklist list');
    });

    await ctx.test('delete document', async () => {
      const res = await ctx.ws.del(`/private/documents/${documentId}`);
      ctx.expectStatus(res, [200, 204], 'delete document');
      documentId = null;
    });
  },
};
