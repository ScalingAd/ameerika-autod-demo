import type { CollectionConfig } from 'payload'

/**
 * Blog posts. Written either by hand in the admin, or pushed in by Soro
 * through /wp-json/soro/v1/publish. The field names mirror the payload the
 * Soro WordPress plugin accepts, so the integration needs no translation layer
 * beyond the route handler.
 */
export const Posts: CollectionConfig = {
  slug: 'posts',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'publishedAt', 'source'],
  },
  access: {
    // Anyone may read a published post; everything else needs a logged-in user.
    read: ({ req: { user } }) => (user ? true : { status: { equals: 'publish' } }),
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'URL on /blogi/<slug>/' },
    },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      index: true,
      options: [
        { label: 'Mustand', value: 'draft' },
        { label: 'Avaldatud', value: 'publish' },
        { label: 'Ootel', value: 'pending' },
        { label: 'Privaatne', value: 'private' },
      ],
    },
    {
      name: 'contentHtml',
      type: 'code',
      admin: { language: 'html', description: 'Artikli sisu HTML-ina.' },
    },
    { name: 'excerpt', type: 'textarea' },
    {
      name: 'metaDescription',
      type: 'textarea',
      maxLength: 320,
      admin: { description: 'Meta description. Hoia 110-158 tähemärgi vahel.' },
    },
    { name: 'focusKeyword', type: 'text' },
    { name: 'category', type: 'text' },
    { name: 'featuredImageUrl', type: 'text' },
    { name: 'publishedAt', type: 'date', index: true },
    {
      name: 'source',
      type: 'select',
      defaultValue: 'manual',
      options: [
        { label: 'Käsitsi', value: 'manual' },
        { label: 'Soro', value: 'soro' },
      ],
      admin: { readOnly: true, position: 'sidebar' },
    },
    {
      name: 'soroArticleId',
      type: 'text',
      unique: true,
      index: true,
      admin: {
        readOnly: true,
        position: 'sidebar',
        description: 'Soro idempotentsusvõti. Takistab dubleerimist kordusel.',
      },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data }) => {
        // Stamp publishedAt the first time a post actually goes live.
        if (data.status === 'publish' && !data.publishedAt) {
          data.publishedAt = new Date().toISOString()
        }
        return data
      },
    ],
  },
}
