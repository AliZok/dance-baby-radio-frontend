<template>
  <div class="privacy-page relative min-h-[100vh] w-full">
    <div class="back-img" :style="`background-image: url(${'/images/background-dance-1.jpg'})`"></div>
    <div class="privacy-overlay"></div>

    <div class="relative z-10 flex justify-center px-4 pt-24 pb-16">
      <article class="privacy-card w-full max-w-[720px] text-white" dir="ltr">
        <div class="privacy-brand font-days text-center mb-6">
          DANCE BABY RADIO
        </div>
        <h1 class="text-center text-[22px] font-bold mb-1">Privacy Policy</h1>
        <p class="text-center text-[13px] text-[#b8eef5] opacity-80 mb-8">
          Last updated: 20 December 2026
        </p>

        <section>
          <h2>About Dance Baby Radio</h2>
          <p>
            Dance Baby Radio (dance-baby-radio.com) is a free online radio for
            dance, electronic, and Persian music. You can listen without an
            account. Creating an account is optional and lets you save your
            own playlists and preferences.
          </p>
        </section>

        <section>
          <h2>What we collect</h2>
          <p>
            If you create an account, we store the information needed to run
            it: your email address and, if you sign in with Google, the name
            and profile picture Google shares with us. We also store the
            playlists and preferences you save while using the site. Account
            and playlist data is stored with our backend provider, Supabase.
          </p>
          <p>
            We do not ask for or store your Google password. Sign-in with
            Google is handled by Google, and we only receive the basic
            profile information described above.
          </p>
        </section>

        <section>
          <h2>How we use it</h2>
          <p>
            We use your information only to operate your account: signing
            you in, showing your name and picture in the site menu, and
            saving and loading your playlists and preferences.
          </p>
          <p>
            We do not sell your personal data, and we do not use it for
            advertising.
          </p>
        </section>

        <section>
          <h2>Deleting your account and data</h2>
          <p>
            You can ask us to delete your account and the data connected to
            it at any time. Email us from the address on your account and we
            will delete it.
          </p>
        </section>

        <section>
          <h2>Contact</h2>
          <p>
            Questions about this policy or your data:
            <a href="mailto:ali.zokaei.1367@gmail.com">ali.zokaei.1367@gmail.com</a>
          </p>
        </section>

        <div class="mt-8 text-center">
          <NuxtLink to="/" class="text-[#84f3ff] hover:opacity-70 text-[14px] transition-opacity">
            Back to Dance Baby Radio
          </NuxtLink>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup>
definePageMeta({
  layout: 'simple',
})

useHead({
  title: 'Privacy Policy | Dance Baby Radio',
  meta: [
    {
      name: 'description',
      content: 'Privacy Policy for Dance Baby Radio — what account data we collect, how we use it, and how to delete it.',
    },
  ],
})
</script>

<style scoped>
.back-img {
  position: absolute;
  inset: 0;
  background-position: center;
  background-size: cover;
  z-index: 0;
  filter: blur(8px);
}

.privacy-overlay {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: linear-gradient(
    160deg,
    rgba(8, 24, 32, 0.55) 0%,
    rgba(4, 16, 22, 0.72) 100%
  );
}

.privacy-card {
  position: relative;
  z-index: 2;
  padding: 32px 28px;
  background: rgba(8, 40, 44, 0.55);
  border: 1px solid rgba(132, 243, 255, 0.18);
  border-radius: 16px;
  backdrop-filter: blur(12px);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
  animation: privacy-in 0.45s ease-out;
}

.privacy-brand {
  color: #94d4e3;
  font-size: 26px;
  letter-spacing: 1px;
}

.privacy-card section {
  margin-bottom: 24px;
}

.privacy-card h2 {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 8px;
  color: #b8eef5;
}

.privacy-card p {
  font-size: 14px;
  line-height: 1.7;
  color: rgba(255, 255, 255, 0.88);
  margin-bottom: 10px;
}

.privacy-card a {
  color: #84f3ff;
}

.privacy-card a:hover {
  opacity: 0.7;
}

@keyframes privacy-in {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
