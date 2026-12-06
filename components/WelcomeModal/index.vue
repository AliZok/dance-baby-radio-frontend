<template>
  <!-- Teleport so loading / Let's GO sit above header chrome (login, brand, menus). -->
  <Teleport to="body">
    <div
      v-if="showMe"
      id="welcome-modal-container"
      class="WelcomeModal"
      :class="{ 'not-ready': !isReady, 'showing-surprise': showSurprise }"
      @click="handleClick"
    >
      <div v-if="!isReady" class="field" aria-hidden="true">
        <div class="field-grid"></div>
        <div class="field-glow"></div>
        <div class="scan-line scan-loading"></div>
        <div class="scan-line scan-line--delay scan-loading"></div>
      </div>

      <div class="inner">
        <div v-if="!showSurprise" class="go-button-wrap">
          <button class="hologram" :class="{ 'is-loading-btn': !isReady }" type="button" :disabled="!isReady">
            <span v-if="isReady" data-text="Let's GO" class="text-go">Let's GO</span>
            <template v-else>
              <span data-text="DANCE BABY RADIO" class="text-brand">DANCE BABY RADIO</span>
              <span data-text="is" class="text-is">is</span>
              <span data-text="LOADING..." class="text-loading">LOADING...</span>
            </template>
          </button>
        </div>

        <div
          v-if="showSurprise"
          class="surprise"
          :class="{ 'surprise--leaving': surpriseLeaving }"
          role="status"
          aria-live="polite"
        >
          <div class="surprise-notes" aria-hidden="true">
            <span>♪</span><span>♫</span><span>♪</span><span>♫</span><span>♪</span>
          </div>
          <p class="surprise-eyebrow">SURPRISE</p>
          <h2 class="surprise-title">Welcome to<br />the party!</h2>
          <p class="surprise-text">You just joined Dance Baby Radio — turn it up and let's dance.</p>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'

const props = defineProps({
  isReady: {
    type: Boolean,
    default: false
  }
})

const Emit = defineEmits(['letsGo'])
const showMe = ref(true)
const showSurprise = ref(false)
const surpriseLeaving = ref(false)
const { markWelcomeUiMounted } = useIntroGate()

let surpriseTimers = []

function handleClick() {
  if (!props.isReady || !showMe.value || showSurprise.value) return
  // Do NOT emit letsGo yet: PlayerMain's playMusic() sets letsGoModal=false
  // on the first line, which unmounts this modal instantly and kills the
  // surprise before it is ever seen. Show the surprise first, fade it
  // after 2 seconds, then emit letsGo (music starts) and unmount.
  // The click is still within the browser's ~5s user-activation window.
  showSurprise.value = true
  surpriseTimers.push(setTimeout(() => {
    surpriseLeaving.value = true
  }, 2000))
  surpriseTimers.push(setTimeout(() => {
    Emit('letsGo')
    showMe.value = false
  }, 2600))
}

const handleKeyPlays = (event) => {
  if (!props.isReady) return
  if (event.code === 'Space' || event.code === 'Enter') {
    handleClick()
  }
}

onMounted(() => {
  // Loading UI is on screen — drop the pure-black boot cover underneath.
  markWelcomeUiMounted()

  if (props.isReady && window.__welcomeClicked) {
    handleClick()
  } else {
    window.__onWelcomeClick = () => {
      handleClick()
    }
  }
  window.addEventListener('keydown', handleKeyPlays)
})

onBeforeUnmount(() => {
  surpriseTimers.forEach((timer) => clearTimeout(timer))
  surpriseTimers = []
  window.removeEventListener('keydown', handleKeyPlays)
  if (window.__onWelcomeClick) {
    window.__onWelcomeClick = null
  }
})
</script>

<style lang="scss">
.WelcomeModal {
  width: 100%;
  height: 100%;
  /* Above header chrome (login / menus ~210) and app promo (1300). */
  z-index: 1500;
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.922);
  overflow: hidden;
  
  &.not-ready {
    cursor: wait !important;
    background: #000;
    
    .inner {
      pointer-events: none;
    }
  }

  &.showing-surprise {
    cursor: default;
    pointer-events: none;
  }

  .field {
    position: absolute;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }

  .field-grid {
    position: absolute;
    inset: -20%;
    background-image:
      linear-gradient(rgba(0, 255, 204, 0.07) 1px, transparent 1px),
      linear-gradient(90deg, rgba(0, 255, 255, 0.05) 1px, transparent 1px);
    background-size: 48px 48px;
    transform: perspective(600px) rotateX(58deg) translateY(-12%);
    transform-origin: center top;
    animation: gridDrift 12s linear infinite;
    opacity: 0.55;
    mask-image: linear-gradient(to bottom, transparent 0%, black 28%, black 78%, transparent 100%);
  }

  .field-glow {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(ellipse 70% 45% at 50% 42%, rgba(0, 255, 204, 0.12), transparent 70%),
      radial-gradient(ellipse 90% 60% at 50% 100%, rgba(0, 180, 220, 0.08), transparent 55%);
    animation: glowPulse 3.5s ease-in-out infinite;
  }

  .go-button-wrap {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    z-index: 2;
  }

  .inner {
    position: relative;
    height: 100vh;
    z-index: 2;
  }

  .surprise {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding: 2rem;
    pointer-events: none;
    animation: surprisePop 0.55s cubic-bezier(0.2, 1.4, 0.4, 1) both;
    transition: opacity 0.6s ease, transform 0.6s ease;
  }

  .surprise--leaving {
    opacity: 0;
    transform: scale(0.92) translateY(-8px);
  }

  .surprise-notes {
    display: flex;
    gap: 0.9rem;
    margin-bottom: 0.6rem;
    font-size: 1.9rem;
    color: #00ffcc;
    text-shadow: 0 0 14px rgba(0, 255, 204, 0.8);

    span {
      display: inline-block;
      animation: noteFloat 1.8s ease-in-out infinite;
    }

    span:nth-child(2) { animation-delay: -0.3s; color: #00ffff; }
    span:nth-child(3) { animation-delay: -0.6s; color: #ff4fd8; }
    span:nth-child(4) { animation-delay: -0.9s; }
    span:nth-child(5) { animation-delay: -1.2s; color: #00ffff; }
  }

  .surprise-eyebrow {
    margin: 0 0 0.5rem;
    font-size: 0.85rem;
    font-weight: 700;
    letter-spacing: 6px;
    color: rgba(255, 255, 255, 0.7);
  }

  .surprise-title {
    margin: 0;
    font-size: clamp(2.4rem, 9vw, 4.2rem);
    line-height: 1.05;
    font-weight: 800;
    letter-spacing: 2px;
    background: linear-gradient(90deg, #00ffcc, #00ffff, #ff4fd8);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    animation: surpriseGlow 1.6s ease-in-out infinite;
  }

  .surprise-text {
    margin: 1rem 0 0;
    max-width: 26rem;
    font-size: 1.05rem;
    line-height: 1.5;
    color: rgba(255, 255, 255, 0.85);
  }

  .text-go {
    transition: 0.7s;
  }

  .text-brand {
    font-size: 1.6rem;
    font-weight: 700;
    letter-spacing: 3px;
    color: #00ffcc;
    text-shadow: 0 0 12px rgba(0, 255, 204, 0.85);
  }

  .text-is {
    font-size: 1rem;
    font-weight: 400;
    font-style: italic;
    letter-spacing: 2px;
    color: rgba(255, 255, 255, 0.7);
  }

  .text-loading {
    color: #00ffcc;
    text-shadow: 0 0 10px rgba(0, 255, 204, 0.8);
    font-size: 1rem;
    letter-spacing: 2px;
    animation: textPulse 1.5s infinite ease-in-out;
  }

  .hologram {
    position: relative;
    padding: 1.5rem 3rem;
    font-size: 1.1rem;
    font-weight: 600;
    color: #fff;
    background: none;
    border: none;
    cursor: pointer;
    overflow: hidden;
    transition: all 0.4s ease;

    &:hover:not(:disabled) {
      box-shadow: 0 0 10px 4px #c7387ead;

      .text-go {
        font-size: 26px;
      }
    }
  }

  button.hologram {
    border: 2px solid rgba(0, 255, 255, 0.5);
    background: rgba(0, 255, 255, 0.1);
    box-shadow: 0 0 15px rgba(0, 255, 255, 0.3);
    backdrop-filter: blur(5px);
    width: 240px;
    height: 230px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 15px;
    
    &.is-loading-btn {
      border: none;
      background: transparent;
      box-shadow: none;
      backdrop-filter: none;
      width: auto;
      height: auto;
      cursor: wait !important;
      pointer-events: none;
    }
  }

  .hologram span {
    position: relative;
    display: inline-block;
    text-shadow: 0 0 8px rgba(0, 255, 255, 0.5);
  }

  .hologram span::before,
  .hologram span::after {
    content: attr(data-text);
    position: absolute;
    left: 0;
    opacity: 0;
    filter: blur(1px);
    transition: all 0.3s ease;
  }

  .hologram span::before {
    top: -2px;
    color: #00ffcc;
    transform: translateX(0);
    animation: glitch 2s infinite;
  }

  .hologram span::after {
    bottom: -2px;
    color: #00ffff;
    transform: translateX(0);
    animation: glitch 2s infinite reverse;
  }

  .scan-line {
    position: absolute;
    left: 0;
    width: 100%;
    height: 2px;
    top: 0;
    filter: blur(0.6px);
    
    &.scan-loading {
      background: linear-gradient(to right,
        transparent,
        rgba(0, 255, 204, 0.15),
        rgba(0, 255, 204, 0.9),
        rgba(0, 255, 204, 0.15),
        transparent);
      animation: scan 1.6s linear infinite;
      box-shadow: 0 0 22px 3px rgba(0, 255, 204, 0.3);
    }

    &.scan-line--delay {
      opacity: 0.35;
      height: 1px;
      filter: blur(1.2px);

      &.scan-loading {
        animation-duration: 2.4s;
        animation-delay: -0.8s;
      }
    }
  }

  @keyframes glitch {
    0%, 100% { transform: translateX(0); opacity: 0.3; }
    20% { transform: translateX(-5px); opacity: 0.5; }
    40% { transform: translateX(5px); opacity: 0.7; }
    60% { transform: translateX(-3px); opacity: 0.5; }
    80% { transform: translateX(3px); opacity: 0.3; }
  }

  @keyframes scan {
    0% { top: -5%; }
    100% { top: 105%; }
  }

  @keyframes textPulse {
    0%, 100% { opacity: 0.6; }
    50% { opacity: 1; text-shadow: 0 0 15px rgba(0, 255, 204, 1); }
  }

  @keyframes gridDrift {
    0% { background-position: 0 0, 0 0; }
    100% { background-position: 0 48px, 48px 0; }
  }

  @keyframes glowPulse {
    0%, 100% { opacity: 0.7; }
    50% { opacity: 1; }
  }

  @keyframes surprisePop {
    0% { opacity: 0; transform: scale(0.6) translateY(18px); }
    60% { opacity: 1; transform: scale(1.06) translateY(0); }
    100% { opacity: 1; transform: scale(1) translateY(0); }
  }

  @keyframes noteFloat {
    0%, 100% { transform: translateY(0) rotate(-6deg); opacity: 0.7; }
    50% { transform: translateY(-12px) rotate(6deg); opacity: 1; }
  }

  @keyframes surpriseGlow {
    0%, 100% { filter: drop-shadow(0 0 12px rgba(0, 255, 204, 0.35)); }
    50% { filter: drop-shadow(0 0 26px rgba(255, 79, 216, 0.45)); }
  }
}
</style>
