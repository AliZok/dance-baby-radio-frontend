<template>
  <!-- PlayerMain lives in PersistentPlayerHost (app.vue); this page only
       gives the dedicated /track/[id] link its route + meta. PlayerMain
       reads the id, loads that track and switches repeat on. -->
  <div class="player-page-slot"></div>
</template>

<script setup>
const route = useRoute()
const { getMusicById } = useMusicAPI()

const trackId = Number(route.params.id)

const { data: track } = await useAsyncData(
  `track-${route.params.id}`,
  async () => {
    if (!Number.isInteger(trackId) || trackId <= 0) return null
    const { data } = await getMusicById(trackId)
    return data
  },
)

const pageTitle = computed(() => {
  if (track.value?.title && track.value?.artist) {
    return `${track.value.title} - ${track.value.artist} | Dance Baby | Dance Baby Radio`
  }
  if (track.value?.title) {
    return `${track.value.title} | Dance Baby | Dance Baby Radio`
  }
  return 'Dance Baby | Dance Baby Radio | Electronic Music, Dance & Persian Music'
})

const pageDescription = computed(() => {
  const trackBit = track.value?.title
    ? `Now playing on repeat: ${track.value.title}${track.value.artist ? ` by ${track.value.artist}` : ''}. `
    : ''
  return `${trackBit}Dance Baby — dance, electronic music, radio music and Persian music. Listen to Dance Baby: موزیک الکترونیک، رادیو موزیک، موزیک رقصی و موزیک شاد. رقص و جشن with Dance Baby.`
})

useSiteSeo({
  title: pageTitle,
  description: pageDescription,
  path: route.path,
  image: track.value?.cover || undefined,
  includeJsonLd: false,
})
</script>
