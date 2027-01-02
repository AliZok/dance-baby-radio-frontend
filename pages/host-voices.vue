<template>
  <div class="host-voices-page relative min-h-[100vh] w-full">
    <div class="back-img" :style="`background-image: url(${'/images/background-dance-1.jpg'})`"></div>
    <div class="host-voices-overlay"></div>

    <div class="relative z-10 flex justify-center px-4 pt-24 pb-16">
      <article class="host-voices-card w-full max-w-[720px] text-white" dir="ltr">
        <div class="host-voices-brand font-days text-center mb-6">
          DANCE BABY RADIO
        </div>
        <h1 class="text-center text-[22px] font-bold mb-1">🎙️ Host Voices</h1>
        <p class="text-center text-[13px] text-[#b8eef5] opacity-80 mb-8">
          The host drops in between the music — one voice every few tracks, at random.
          Every voice lives here, separate from the music library.
        </p>

        <div v-if="isLoading" class="text-center opacity-80">Loading voices…</div>
        <div v-else-if="error" class="text-center text-[#ff9a9a]">{{ error }}</div>
        <div v-else-if="!voices.length" class="text-center opacity-80">
          No host voices yet — the first one is on its way.
        </div>

        <ul v-else class="voice-list">
          <li v-for="voice in voices" :key="voice.id" class="voice-item">
            <div class="voice-head">
              <span class="voice-badge">🎙️ HOST VOICE</span>
              <span v-if="voice.duration" class="voice-duration">{{ voice.duration }}</span>
            </div>
            <div class="voice-title">{{ voice.title || 'Host Voice' }}</div>
            <div v-if="voice.artist" class="voice-artist">{{ voice.artist }}</div>
            <audio v-if="voice.audio" class="voice-audio" controls preload="none" :src="voice.audio"></audio>
          </li>
        </ul>
      </article>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useMusicAPI } from '@/composables/useMusicAPI'

definePageMeta({
  layout: 'simple',
})

useHead({
  title: 'Host Voices | Dance Baby Radio',
  meta: [
    {
      name: 'description',
      content: 'Host voices on Dance Baby Radio — the host drops in between the music, one voice every few tracks.',
    },
  ],
})

const { getHostVoices } = useMusicAPI()
const voices = ref([])
const isLoading = ref(true)
const error = ref('')

onMounted(async () => {
  try {
    const { data, error: fetchError } = await getHostVoices()
    if (fetchError) {
      error.value = 'Could not load host voices right now.'
    } else {
      voices.value = (data || []).filter((voice) => voice.is_active !== false)
    }
  } catch {
    error.value = 'Could not load host voices right now.'
  } finally {
    isLoading.value = false
  }
})
</script>

<style scoped>
.host-voices-page .back-img {
  position: fixed;
  inset: 0;
  background-size: cover;
  background-position: center;
  z-index: 0;
}

.host-voices-overlay {
  position: fixed;
  inset: 0;
  background: rgba(4, 18, 28, 0.72);
  backdrop-filter: blur(6px);
  z-index: 0;
}

.host-voices-card {
  background: rgba(10, 34, 48, 0.55);
  border: 1px solid rgba(184, 238, 245, 0.18);
  border-radius: 20px;
  padding: 32px 28px;
}

.host-voices-brand {
  letter-spacing: 2px;
  font-size: 20px;
}

.voice-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.voice-item {
  border: 1px solid rgba(184, 238, 245, 0.16);
  border-radius: 14px;
  padding: 16px;
  background: rgba(255, 255, 255, 0.05);
}

.voice-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.voice-badge {
  font-size: 11px;
  letter-spacing: 1.5px;
  color: #64eeff;
}

.voice-duration {
  font-size: 12px;
  opacity: 0.75;
}

.voice-title {
  font-weight: 700;
  font-size: 16px;
}

.voice-artist {
  font-size: 13px;
  opacity: 0.8;
  margin-top: 2px;
}

.voice-audio {
  width: 100%;
  margin-top: 12px;
}
</style>
