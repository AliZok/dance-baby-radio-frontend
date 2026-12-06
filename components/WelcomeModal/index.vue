<template>
  <!-- Teleport so loading / Let's GO sit above header chrome (login, brand, menus). -->
  <Teleport to="body">
    <div
      v-if="showMe"
      id="welcome-modal-container"
      class="WelcomeModal"
      :class="{ 'not-ready': !isReady, 'showing-enjoy': showEnjoy }"
      @click="handleClick"
    >
      <div v-if="!isReady" class="field" aria-hidden="true">
        <div class="field-grid"></div>
        <div class="field-glow"></div>
        <div class="scan-line scan-loading"></div>
        <div class="scan-line scan-line--delay scan-loading"></div>
      </div>

      <div class="inner">
        <div v-if="!showEnjoy" class="go-button-wrap">
          <button class="hologram" :class="{ 'is-loading-btn': !isReady }" type="button" :disabled="!isReady">
            <span v-if="isReady" data-text="Let's GO" class="text-go">Let's GO</span>
            <template v-else>
              <span data-text="DANCE BABY RADIO" class="text-brand">DANCE BABY RADIO</span>
              <span data-text="is" class="text-is">is</span>
              <span data-text="LOADING..." class="text-loading">LOADING...</span>
            </template>
          </button>
        </div>

        <!-- Enjoy Music explosion: a box tears open, mist bursts out,
             and the text flies in from far away, hits, then fades. -->
        <div
          v-if="showEnjoy"
          class="enjoy"
          :class="{ 'enjoy--leaving': enjoyLeaving }"
          role="status"
          aria-live="polite"
        >
          <div class="enjoy-flash" aria-hidden="true"></div>

          <div class="enjoy-smoke" aria-hidden="true">
            <span class="smoke smoke--purple"></span>
            <span class="smoke smoke--green"></span>
            <span class="smoke smoke--blue"></span>
            <span class="smoke smoke--pink"></span>
            <span class="smoke smoke--cyan"></span>
          </div>

          <div class="enjoy-burst" aria-hidden="true">
            <span class="burst-ring"></span>
            <span class="burst-ring burst-ring--2"></span>
            <span class="burst-ring burst-ring--3"></span>
            <span class="burst-shard" style="--tx: -190px; --ty: -140px; --r: -42deg; --c: #00ffcc;"></span>
            <span class="burst-shard" style="--tx: 200px; --ty: -120px; --r: 38deg; --c: #a855f7;"></span>
            <span class="burst-shard" style="--tx: -220px; --ty: 60px; --r: 70deg; --c: #00ffff;"></span>
            <span class="burst-shard" style="--tx: 210px; --ty: 110px; --r: -65deg; --c: #ff4fd8;"></span>
            <span class="burst-shard" style="--tx: -90px; --ty: -210px; --r: 20deg; --c: #7dd3fc;"></span>
            <span class="burst-shard" style="--tx: 110px; --ty: 200px; --r: -25deg; --c: #34d399;"></span>
            <span class="burst-shard" style="--tx: -40px; --ty: 230px; --r: 55deg; --c: #c084fc;"></span>
            <span class="burst-shard" style="--tx: 40px; --ty: -230px; --r: -80deg; --c: #00ffcc;"></span>
          </div>

          <div class="enjoy-box" aria-hidden="true">
            <div class="box-half box-half--left"><span>♪</span></div>
            <div class="box-half box-half--right"><span>♫</span></div>
          </div>

          <div class="enjoy-notes" aria-hidden="true">
            <span>♪</span><span>♫</span><span>♪</span><span>♫</span><span>♪</span>
          </div>

          <h2 class="enjoy-title">Enjoy<br />Music</h2>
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
const showEnjoy = ref(false)
const enjoyLeaving = ref(false)
const { markWelcomeUiMounted } = useIntroGate()

let enjoyTimers = []

function handleClick() {
  if (!props.isReady || !showMe.value || showEnjoy.value) return
  // Do NOT emit letsGo yet: PlayerMain's playMusic() sets letsGoModal=false
  // on the first line, which unmounts this modal instantly and kills the
  // explosion before it is ever seen. Show the Enjoy Music blast first
  // (2.4s), then emit letsGo (music starts) and unmount.
  // The click is still within the browser's ~5s user-activation window.
  showEnjoy.value = true
  enjoyTimers.push(setTimeout(() => {
    enjoyLeaving.value = true
  }, 1800))
  enjoyTimers.push(setTimeout(() => {
    Emit('letsGo')
    showMe.value = false
  }, 2400))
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
  enjoyTimers.forEach((timer) => clearTimeout(timer))
  enjoyTimers = []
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

  /* --- Enjoy Music explosion --- */
  &.showing-enjoy {
    cursor: default;
    pointer-events: none;
  }

  .enjoy {
    position: absolute;
    inset: 0;
    z-index: 3;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    overflow: hidden;
    pointer-events: none;
    transition: opacity 0.6s ease;

    &.enjoy--leaving {
      opacity: 0;
    }
  }

  .enjoy-flash {
    position: absolute;
    inset: 0;
    z-index: 1;
    background: radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.9), rgba(0, 255, 255, 0.25) 35%, transparent 65%);
    opacity: 0;
    animation: flashOut 0.55s ease-out both;
  }

  .enjoy-smoke {
    position: absolute;
    inset: 0;
    z-index: 2;
    overflow: hidden;
  }

  .smoke {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 340px;
    height: 340px;
    margin: -170px 0 0 -170px;
    border-radius: 50%;
    filter: blur(55px);
    mix-blend-mode: screen;
    opacity: 0;
    animation: smokeDrift 2.4s ease-out both;
  }

  .smoke--purple { background: radial-gradient(circle, rgba(168, 85, 247, 0.85), transparent 70%); --sx: -180px; --sy: -140px; animation-delay: 0.05s; }
  .smoke--green { background: radial-gradient(circle, rgba(0, 255, 204, 0.8), transparent 70%); --sx: 190px; --sy: 130px; animation-delay: 0.1s; }
  .smoke--blue { background: radial-gradient(circle, rgba(0, 180, 255, 0.85), transparent 70%); --sx: 170px; --sy: -160px; }
  .smoke--pink { background: radial-gradient(circle, rgba(255, 79, 216, 0.75), transparent 70%); --sx: -190px; --sy: 150px; animation-delay: 0.15s; }
  .smoke--cyan { background: radial-gradient(circle, rgba(0, 255, 255, 0.7), transparent 70%); width: 260px; height: 260px; margin: -130px 0 0 -130px; --sx: 0; --sy: 0; animation-delay: 0.05s; }

  .enjoy-burst {
    position: absolute;
    inset: 0;
    z-index: 4;
  }

  .burst-ring {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 60px;
    height: 60px;
    margin: -30px 0 0 -30px;
    border: 2px solid rgba(0, 255, 204, 0.9);
    border-radius: 50%;
    opacity: 0;
    animation: ringBlast 0.85s ease-out both;
  }

  .burst-ring--2 { border-color: rgba(168, 85, 247, 0.9); animation-delay: 0.08s; }
  .burst-ring--3 { border-color: rgba(0, 180, 255, 0.9); animation-delay: 0.16s; }

  .burst-shard {
    position: absolute;
    left: 50%;
    top: 50%;
    width: 14px;
    height: 14px;
    margin: -7px 0 0 -7px;
    background: var(--c, #00ffcc);
    border-radius: 3px;
    box-shadow: 0 0 12px var(--c, #00ffcc);
    opacity: 0;
    animation: shardFly 0.9s cubic-bezier(0.2, 0.7, 0.3, 1) both;
  }

  .enjoy-box {
    position: absolute;
    left: 50%;
    top: 50%;
    z-index: 3;
    width: 170px;
    height: 170px;
    margin: -85px 0 0 -85px;
  }

  .box-half {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 3rem;
    color: #00ffcc;
    text-shadow: 0 0 18px rgba(0, 255, 204, 0.9);
    background: linear-gradient(160deg, rgba(20, 30, 60, 0.95), rgba(8, 12, 28, 0.95));
    border: 2px solid rgba(0, 255, 255, 0.55);
    box-shadow: inset 0 0 24px rgba(0, 255, 255, 0.15), 0 0 30px rgba(168, 85, 247, 0.35);
  }

  .box-half--left {
    left: 0;
    border-right: none;
    border-radius: 14px 0 0 14px;
    clip-path: polygon(0 0, 100% 0, 88% 18%, 100% 38%, 84% 55%, 98% 74%, 86% 100%, 0 100%);
    animation: boxTearLeft 0.7s ease-in both;
  }

  .box-half--right {
    right: 0;
    border-left: none;
    border-radius: 0 14px 14px 0;
    clip-path: polygon(12% 0, 100% 0, 100% 100%, 14% 100%, 2% 74%, 16% 55%, 0% 38%, 12% 18%);
    animation: boxTearRight 0.7s ease-in both;
  }

  .box-half span {
    display: inline-block;
    animation: noteBurst 0.9s ease-out both;
  }

  .enjoy-notes {
    position: absolute;
    left: 50%;
    top: 50%;
    z-index: 4;
    display: flex;
    gap: 1.1rem;
    transform: translate(-50%, -50%);
    font-size: 1.9rem;
    color: #00ffcc;
    text-shadow: 0 0 14px rgba(0, 255, 204, 0.8);
  }

  .enjoy-notes span {
    display: inline-block;
    opacity: 0;
    animation: noteBurst 1.1s ease-out both;
  }

  .enjoy-notes span:nth-child(2) { animation-delay: 0.08s; color: #00ffff; }
  .enjoy-notes span:nth-child(3) { animation-delay: 0.16s; color: #ff4fd8; }
  .enjoy-notes span:nth-child(4) { animation-delay: 0.24s; color: #c084fc; }
  .enjoy-notes span:nth-child(5) { animation-delay: 0.32s; color: #00ffff; }

  .enjoy-title {
    position: relative;
    z-index: 6;
    margin: 0;
    font-size: clamp(3rem, 15vw, 6.8rem);
    line-height: 0.95;
    font-weight: 900;
    letter-spacing: 3px;
    text-align: center;
    background: linear-gradient(90deg, #c084fc, #00ffff 45%, #00ffcc 75%, #a855f7);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
    filter: drop-shadow(0 0 22px rgba(168, 85, 247, 0.55)) drop-shadow(0 0 34px rgba(0, 255, 204, 0.35));
    opacity: 0;
    animation: enjoyZoom 2.4s cubic-bezier(0.2, 0.9, 0.25, 1) both;
  }

  @keyframes flashOut {
    0% { opacity: 0.95; }
    100% { opacity: 0; }
  }

  @keyframes smokeDrift {
    0% { opacity: 0; transform: scale(0.35); }
    22% { opacity: 0.75; }
    100% { opacity: 0; transform: scale(1.7) translate(var(--sx, 0), var(--sy, 0)); }
  }

  @keyframes ringBlast {
    0% { opacity: 0.95; transform: scale(1); }
    100% { opacity: 0; transform: scale(9); }
  }

  @keyframes shardFly {
    0% { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1); }
    100% { opacity: 0; transform: translate(var(--tx), var(--ty)) rotate(var(--r)) scale(0.35); }
  }

  @keyframes boxTearLeft {
    0% { opacity: 1; transform: translate(0, 0) rotate(0deg); }
    100% { opacity: 0; transform: translate(-110px, -30px) rotate(-20deg); }
  }

  @keyframes boxTearRight {
    0% { opacity: 1; transform: translate(0, 0) rotate(0deg); }
    100% { opacity: 0; transform: translate(110px, -30px) rotate(20deg); }
  }

  @keyframes noteBurst {
    0% { opacity: 0; transform: translateY(0) scale(0.6); }
    30% { opacity: 1; }
    100% { opacity: 0; transform: translateY(-90px) scale(1.15); }
  }

  @keyframes enjoyZoom {
    0% { opacity: 0; transform: scale(0.25) translateY(40px); filter: blur(16px); }
    16% { opacity: 1; transform: scale(1.18) translateY(0); filter: blur(0); }
    26% { transform: scale(1); }
    72% { opacity: 1; transform: scale(1); filter: blur(0); }
    100% { opacity: 0; transform: scale(1.14) translateY(-12px); filter: blur(8px); }
  }

}

</style>
