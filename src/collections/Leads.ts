import type { CollectionConfig } from 'payload'

/**
 * Every enquiry is written here before the email goes out, so a Resend outage
 * or a bad address loses a lead from the inbox but never from the database.
 */
export const Leads: CollectionConfig = {
  slug: 'leads',
  admin: {
    useAsTitle: 'nimi',
    defaultColumns: ['nimi', 'telefon', 'vorm', 'emailStatus', 'createdAt'],
  },
  access: {
    read: ({ req: { user } }) => Boolean(user),
    create: () => false, // only ever written server-side by /vorm/
    update: ({ req: { user } }) => Boolean(user),
    delete: ({ req: { user } }) => Boolean(user),
  },
  fields: [
    { name: 'nimi', type: 'text', required: true },
    { name: 'telefon', type: 'text', required: true },
    { name: 'email', type: 'text' },
    { name: 'soov', type: 'textarea' },
    { name: 'eelarve', type: 'text' },
    { name: 'kategooria', type: 'text' },
    {
      name: 'vorm',
      type: 'text',
      admin: { readOnly: true, position: 'sidebar', description: 'Kumb vorm päringu saatis.' },
    },
    {
      name: 'emailStatus',
      type: 'select',
      defaultValue: 'pending',
      options: [
        { label: 'Saatmata', value: 'pending' },
        { label: 'Saadetud', value: 'sent' },
        { label: 'Ebaõnnestus', value: 'failed' },
      ],
      admin: { readOnly: true, position: 'sidebar' },
    },
    { name: 'emailError', type: 'text', admin: { readOnly: true, position: 'sidebar' } },
    { name: 'lehekulg', type: 'text', admin: { readOnly: true, position: 'sidebar' } },
  ],
}
