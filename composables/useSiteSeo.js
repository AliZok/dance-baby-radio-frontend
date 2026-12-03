const SITE_URL = 'https://dance-baby-radio.com'
const SITE_NAME = 'Dance Baby'
const FULL_SITE_NAME = 'Dance Baby Radio'
const OG_IMAGE = `${SITE_URL}/images/background-dance-1.jpg`
const LOGO_IMAGE = `${SITE_URL}/favicon/dancy-girl.png?v=2`

export const DEFAULT_TITLE =
  'Dance Baby | Dance Baby Radio, Electronic & Persian Music'

export const DEFAULT_DESCRIPTION =
  'Listen to Dance Baby Radio, a free online radio for dance, electronic and Persian music. Stream Dance Baby hits for your party. رقص کن، جشن بگیر و انرژی بگیر.'

export const DEFAULT_KEYWORDS = [
  'dance baby',
  'Dance Baby',
  'dance baby radio',
  'Dance Baby Radio',
  'dance radio',
  'electronic music radio',
  'Persian music radio',
  'free online radio',
  'radio music',
  'party music',
  'موزیک الکترونیک',
  'رادیو موزیک',
  'موزیک رقصی',
  'موزیک ایرانی',
  'موزیک شاد',
  'رقص',
].join(', ')

/**
 * @param {{
 *   title?: string | import('vue').Ref | import('vue').ComputedRef,
 *   description?: string | import('vue').Ref | import('vue').ComputedRef,
 *   path?: string,
 *   image?: string,
 *   includeJsonLd?: boolean
 * }} [overrides]
 */
export function useSiteSeo(overrides = {}) {
  const title = computed(() => unref(overrides.title) || DEFAULT_TITLE)

  const description = computed(
    () => unref(overrides.description) || DEFAULT_DESCRIPTION
  )

  const path = overrides.path || '/'
  const canonical = `${SITE_URL}${path === '/' ? '' : path}`
  const image = overrides.image || OG_IMAGE
  const includeJsonLd = overrides.includeJsonLd !== false

  useSeoMeta({
    title,
    description,
    keywords: DEFAULT_KEYWORDS,
    author: FULL_SITE_NAME,

    robots:
      'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',

    ogType: 'website',
    ogSiteName: FULL_SITE_NAME,
    ogTitle: title,
    ogDescription: description,
    ogUrl: canonical,
    ogImage: image,
    ogImageSecureUrl: image,
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt:
      'Dance Baby Radio — dance, electronic and Persian music',

    ogLocale: 'en_US',
    ogLocaleAlternate: 'fa_IR',

    twitterCard: 'summary_large_image',
    twitterTitle: title,
    twitterDescription: description,
    twitterImage: image,
    twitterImageAlt:
      'Dance Baby Radio — dance, electronic and Persian music',
  })

  const headConfig = {
    htmlAttrs: {
      lang: 'en',
    },

    link: [
      {
        rel: 'canonical',
        href: canonical,
      },
      {
        rel: 'alternate',
        hreflang: 'en',
        href: canonical,
      },
      {
        rel: 'alternate',
        hreflang: 'fa',
        href: canonical,
      },
      {
        rel: 'alternate',
        hreflang: 'x-default',
        href: canonical,
      },
    ],
  }

  if (includeJsonLd) {
    headConfig.script = [
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'WebSite',
              '@id': `${SITE_URL}/#website`,
              url: SITE_URL,
              name: SITE_NAME,
              alternateName: [
                FULL_SITE_NAME,
                'Dance Baby',
                'رادیو دنس بیبی',
              ],
              description: DEFAULT_DESCRIPTION,
              inLanguage: ['en', 'fa'],
              image: {
                '@id': `${SITE_URL}/#primaryimage`,
              },
              publisher: {
                '@id': `${SITE_URL}/#radiostation`,
              },
            },
            {
              '@type': 'ImageObject',
              '@id': `${SITE_URL}/#primaryimage`,
              url: OG_IMAGE,
              contentUrl: OG_IMAGE,
              width: 1200,
              height: 630,
              caption:
                'Dance Baby Radio — electronic, dance and Persian music',
            },
            {
              '@type': 'RadioStation',
              '@id': `${SITE_URL}/#radiostation`,
              name: SITE_NAME,
              alternateName: [
                FULL_SITE_NAME,
                'Dance Baby',
                'رادیو دنس بیبی',
              ],
              url: SITE_URL,
              logo: {
                '@type': 'ImageObject',
                url: LOGO_IMAGE,
              },
              image: {
                '@id': `${SITE_URL}/#primaryimage`,
              },
              description: DEFAULT_DESCRIPTION,
              slogan: 'Stream Dance Baby hits for your party',
              genre: [
                'Electronic music',
                'Dance music',
                'Persian music',
                'Party music',
                'Radio music',
                'موزیک الکترونیک',
                'موزیک رقصی',
                'موزیک ایرانی',
                'موزیک شاد',
              ],
              inLanguage: ['en', 'fa'],
            },
            {
              '@type': 'MusicPlaylist',
              '@id': `${SITE_URL}/#live-radio`,
              name: 'Dance Baby Radio Live Stream',
              alternateName: 'Dance Baby Live Radio',
              description:
                'Listen to the Dance Baby live radio stream for continuous dance, electronic and Persian music.',
              url: SITE_URL,
              image: {
                '@id': `${SITE_URL}/#primaryimage`,
              },
              genre: [
                'Electronic music',
                'Dance music',
                'Persian music',
              ],
              inLanguage: ['en', 'fa'],
              isPartOf: {
                '@id': `${SITE_URL}/#website`,
              },
            },
          ],
        }),
      },
    ]
  }

  useHead(headConfig)

  return {
    SITE_URL,
    SITE_NAME,
    FULL_SITE_NAME,
    DEFAULT_TITLE,
    DEFAULT_DESCRIPTION,
    DEFAULT_KEYWORDS,
  }
}