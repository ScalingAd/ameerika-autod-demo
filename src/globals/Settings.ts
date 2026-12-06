import type { GlobalConfig } from 'payload'

/** Holds the IndexNow key Soro asks us to generate and host. */
export const Settings: GlobalConfig = {
  slug: 'settings',
  access: { read: () => true },
  fields: [
    {
      name: 'indexNowKey',
      type: 'text',
      admin: { readOnly: true, description: 'Genereeritud Soro /setup-indexnow päringul.' },
    },
  ],
}
