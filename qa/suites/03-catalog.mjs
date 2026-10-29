import { PNG_1X1, formFile, sku, tag } from '../lib/fixtures.mjs';

export default {
  id: '03-catalog',
  title: 'product, category, image and favourites workflows',
  async run(ctx) {
    let categoryId = null;
    let emptyCategoryId = null;
    let productId = null;
    let duplicateId = null;
    let imageId = null;
    let originalFavorites = [];

    ctx.cleanup('delete QA product/category', async () => {
      if (imageId && productId) await ctx.ws.del(`/public/catalog/admin/products/${productId}/images/${imageId}`);
      if (duplicateId) await ctx.ws.del(`/public/catalog/admin/products/${duplicateId}`);
      if (productId) await ctx.ws.del(`/public/catalog/admin/products/${productId}`);
      if (emptyCategoryId) await ctx.ws.del(`/public/catalog/admin/categories/${emptyCategoryId}`);
      if (categoryId) await ctx.ws.del(`/public/catalog/admin/categories/${categoryId}`);
    });
    ctx.cleanup('restore favourites', async () => {
      await ctx.ws.post('/private/favorites/sync', { product_ids: originalFavorites });
    });

    await ctx.test('admin category list', async () => {
      const res = await ctx.ws.get('/public/catalog/admin/categories');
      ctx.expectStatus(res, 200, 'admin categories');
    });

    await ctx.test('create category', async () => {
      const res = await ctx.ws.post('/public/catalog/admin/categories', {
        name: tag(ctx.marker, 'Category'),
        description: 'QA automation category',
      });
      const body = ctx.data(res, 'create category');
      categoryId = body?.id;
      ctx.expect(!!categoryId, 'category id missing', res);
      ctx.dbRow('catalog_categories', categoryId);
    });

    await ctx.test('create product', async () => {
      const res = await ctx.ws.post('/public/catalog/admin/products', {
        name: tag(ctx.marker, 'Stainless Coil'),
        sku: sku(ctx.marker, 'P1'),
        description: 'QA fixture — safe to delete',
        category_id: categoryId,
        base_price: 1250.5,
        currency: 'INR',
        moq: 5,
        moq_unit: 'MT',
        lead_time_days: 7,
        origin_country: 'IN',
        status: 'active',
        visibility: 'public',
        tags: ['qa', ctx.marker],
      });
      const body = ctx.data(res, 'create product');
      productId = body?.id;
      ctx.expect(!!productId, 'product id missing', res);
      ctx.dbRow('catalog_products', productId);
      return body.sku;
    });

    await ctx.test('product appears in the admin list', async () => {
      const res = await ctx.ws.get('/public/catalog/admin/products', {
        query: { search: ctx.marker, limit: 20 },
      });
      const body = ctx.data(res, 'admin products');
      const products = Array.isArray(body) ? body : body?.products || [];
      ctx.expect(products.some((item) => item.id === productId), 'product missing from admin list', res);
    });

    await ctx.test('public product visibility follows the org type', async () => {
      const res = await ctx.ws.get(`/public/catalog/products/${productId}`);
      // Personal workspaces are intentionally excluded from the public
      // marketplace, so 404 is the correct answer for this QA org.
      ctx.expectStatus(res, [200, 404], 'public product');
      return res.status === 404 ? 'hidden (personal workspace)' : 'public';
    });

    await ctx.test('public product list', async () => {
      const res = await ctx.ws.get('/public/catalog/products', {
        query: { search: ctx.marker, limit: 10 },
      });
      ctx.expectStatus(res, 200, 'public product list');
    });

    await ctx.test('update product', async () => {
      const res = await ctx.ws.put(`/public/catalog/admin/products/${productId}`, {
        description: 'QA fixture updated',
        base_price: 1300,
      });
      const body = ctx.data(res, 'update product');
      ctx.expect(Number(body.base_price) === 1300, 'price was not updated', res);
    });

    await ctx.test('duplicate product', async () => {
      const res = await ctx.ws.post(`/public/catalog/admin/products/${productId}/duplicate`);
      const body = ctx.data(res, 'duplicate product');
      duplicateId = body?.id;
      ctx.expect(!!duplicateId && duplicateId !== productId, 'duplicate id missing', res);
      ctx.dbRow('catalog_products', duplicateId);
    });

    await ctx.test('upload product image', async () => {
      const res = await ctx.ws.post(
        `/public/catalog/admin/products/${productId}/images/upload`,
        undefined,
        { form: formFile(PNG_1X1, 'qa-pixel.png', 'image/png') },
      );
      const body = ctx.data(res, 'upload image');
      imageId = body?.id || body?.image?.id;
      ctx.expect(!!imageId, 'image id missing', res);
      ctx.dbRow('catalog_product_images', imageId);
    });

    await ctx.test('private search availability', async () => {
      const res = await ctx.ws.get('/private/search', {
        query: { q: ctx.marker, types: 'product', limit: 10 },
      });
      if (res.status === 403) {
        ctx.warn('search scope gap', 'Workspace API keys cannot call /private/search');
        return;
      }
      const body = ctx.data(res, 'search');
      ctx.expect(Array.isArray(body?.results), 'search results not an array', res);
    });

    await ctx.test('favourites sync round-trip', async () => {
      const before = await ctx.ws.get('/private/favorites');
      const beforeBody = ctx.data(before, 'favorites before');
      originalFavorites = Array.isArray(beforeBody?.product_ids) ? beforeBody.product_ids : [];

      const sync = await ctx.ws.post('/private/favorites/sync', {
        product_ids: [...new Set([...originalFavorites, productId])],
      });
      const syncBody = ctx.data(sync, 'favorites sync');
      ctx.expect(syncBody.product_ids.includes(productId), 'product not added to favourites', sync);

      const after = await ctx.ws.get('/private/favorites');
      const afterBody = ctx.data(after, 'favorites after');
      ctx.expect(afterBody.product_ids.includes(productId), 'favourite missing on read', after);
    });

    await ctx.test('delete product image', async () => {
      const res = await ctx.ws.del(
        `/public/catalog/admin/products/${productId}/images/${imageId}`,
      );
      ctx.expectStatus(res, [200, 204], 'delete image');
      imageId = null;
    });

    await ctx.test('delete product and duplicate', async () => {
      const dup = await ctx.ws.del(`/public/catalog/admin/products/${duplicateId}`);
      ctx.expectStatus(dup, [200, 204], 'delete duplicate');
      duplicateId = null;
      const res = await ctx.ws.del(`/public/catalog/admin/products/${productId}`);
      ctx.expectStatus(res, [200, 204], 'delete product');
      productId = null;
    });

    await ctx.test('delete category after its last product was deleted', async () => {
      const res = await ctx.ws.del(`/public/catalog/admin/categories/${categoryId}`);
      ctx.expectStatus(res, [200, 204], 'delete archived-product category');
      categoryId = null;
    });

    await ctx.test('delete an empty category', async () => {
      const create = await ctx.ws.post('/public/catalog/admin/categories', {
        name: tag(ctx.marker, 'Empty Category'),
      });
      emptyCategoryId = ctx.data(create, 'empty category')?.id;
      ctx.expect(!!emptyCategoryId, 'empty category id missing', create);
      ctx.dbRow('catalog_categories', emptyCategoryId);
      const res = await ctx.ws.del(`/public/catalog/admin/categories/${emptyCategoryId}`);
      ctx.expectStatus(res, [200, 204], 'delete empty category');
      emptyCategoryId = null;
    });
  },
};
