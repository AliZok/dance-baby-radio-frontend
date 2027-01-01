<template>
  <div class="auth-page relative min-h-[100vh] w-full">
    <div class="back-img" :style="`background-image: url(${'/images/background-dance-1.jpg'})`"></div>
    <div class="auth-overlay"></div>

    <div class="z-10 absolute inset-0 flex items-center justify-center px-4 py-10">
      <div class="auth-card w-full max-w-[380px]">
        <div class="auth-brand font-days text-center mb-6">
          DANCE BABY RADIO
        </div>
        <h2 class="text-white text-center text-[18px] font-bold mb-1">Sign up</h2>
        <p class="text-center text-[13px] text-[#b8eef5] opacity-80 mb-6">
          Create an account with your email and password
        </p>

        <Form
          @submit="handleRegister"
          :validation-schema="schema"
          class="text-white text-[14px] text-left"
          dir="ltr"
        >
          <div class="my-input mb-4">
            <label class="text-left mb-2 block">Email</label>
            <Field
              name="email"
              type="email"
              autocomplete="email"
              placeholder="example@email.com"
              class="w-full py-3 px-3 rounded-lg"
            />
            <ErrorMessage name="email" class="text-[12px] text-[#ff6b8a] mt-1 block" />
          </div>

          <div class="my-input mb-4">
            <label class="text-left mb-2 block">Password</label>
            <div class="password-field">
              <Field
                name="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="new-password"
                class="w-full py-3 px-3 rounded-lg"
              />
              <button
                type="button"
                class="password-toggle"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                :aria-pressed="showPassword"
                @click="showPassword = !showPassword"
              >
                <svg v-if="showPassword" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                </svg>
                <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                  <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
            </div>
            <ErrorMessage name="password" class="text-[12px] text-[#ff6b8a] mt-1 block" />
          </div>

          <div class="my-input mb-4">
            <label class="text-left mb-2 block">Confirm password</label>
            <div class="password-field">
              <Field
                name="repeatPassword"
                :type="showRepeatPassword ? 'text' : 'password'"
                autocomplete="new-password"
                class="w-full py-3 px-3 rounded-lg"
              />
              <button
                type="button"
                class="password-toggle"
                :aria-label="showRepeatPassword ? 'Hide password' : 'Show password'"
                :aria-pressed="showRepeatPassword"
                @click="showRepeatPassword = !showRepeatPassword"
              >
                <svg v-if="showRepeatPassword" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                </svg>
                <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                  <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </button>
            </div>
            <ErrorMessage name="repeatPassword" class="text-[12px] text-[#ff6b8a] mt-1 block" />
          </div>

          <p v-if="authError" class="text-[13px] text-[#ff6b8a] text-center mb-3 leading-relaxed">
            {{ authError }}
          </p>

          <button
            type="submit"
            :disabled="loading"
            class="auth-btn w-full h-[50px] font-bold text-[17px] rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {{ loading ? 'Creating account...' : 'Sign up' }}
          </button>

          <div class="mt-5 text-center">
            <NuxtLink to="/login" class="text-[#84f3ff] hover:opacity-70 text-[14px] transition-opacity">
              Already have an account? Sign in
            </NuxtLink>
          </div>
        </Form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { Form, Field, ErrorMessage } from 'vee-validate'
import * as yup from 'yup'

definePageMeta({
  layout: 'simple',
})

const router = useRouter()
const { signUp, loading, authError, clearAuthError } = useSupabase()
const { toast } = useToast()
const showPassword = ref(false)
const showRepeatPassword = ref(false)

const schema = yup.object({
  email: yup
    .string()
    .required('Please enter your email.')
    .email('Please enter a valid email.'),
  password: yup
    .string()
    .required('Please enter your password.')
    .min(6, 'Password must be at least 6 characters.'),
  repeatPassword: yup
    .string()
    .required('Please confirm your password.')
    .oneOf([yup.ref('password')], 'Passwords do not match.'),
})

const handleRegister = async (values) => {
  clearAuthError()

  const { error } = await signUp({
    email: values.email,
    password: values.password,
  })

  if (error) {
    toast.error(error.message || 'Registration failed. Please try again.', {
      title: 'Sign up failed',
    })
    return
  }

  toast.info(
    'Please check your inbox and confirm your signup. The confirmation email is sent by Supabase.',
    {
      title: 'Check your email',
      duration: 10000,
    },
  )

  setTimeout(async () => {
    await router.push('/login')
  }, 10000)
}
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

.auth-overlay {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: linear-gradient(
    160deg,
    rgba(8, 24, 32, 0.55) 0%,
    rgba(4, 16, 22, 0.72) 100%
  );
}

.auth-card {
  position: relative;
  z-index: 2;
  padding: 28px 24px;
  background: rgba(8, 40, 44, 0.55);
  border: 1px solid rgba(132, 243, 255, 0.18);
  border-radius: 16px;
  backdrop-filter: blur(12px);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.35);
  animation: auth-in 0.45s ease-out;
}

.auth-brand {
  color: #94d4e3;
  font-size: 26px;
  letter-spacing: 1px;
}

.auth-btn {
  background: rgba(132, 243, 255, 0.28);
  color: #fff;
  transition: background 0.25s ease, transform 0.2s ease;
}

.auth-btn:hover:not(:disabled) {
  background: rgba(132, 243, 255, 0.75);
  transform: translateY(-1px);
}

.my-input :deep(input) {
  background: rgba(16, 25, 26, 0.72);
  color: #fff;
  border: 1px solid rgba(132, 243, 255, 0.15);
  outline: none;
  transition: border-color 0.2s ease;
}

.my-input :deep(input:focus) {
  border-color: rgba(132, 243, 255, 0.55);
}

.my-input :deep(input::placeholder) {
  color: rgba(255, 255, 255, 0.35);
}

.password-field {
  position: relative;
}

.password-field :deep(input) {
  padding-inline-end: 2.75rem;
}

.password-toggle {
  position: absolute;
  top: 50%;
  inset-inline-end: 0.75rem;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: rgba(255, 255, 255, 0.65);
  cursor: pointer;
  transition: color 0.2s ease, background 0.2s ease;
}

.password-toggle:hover {
  color: #fff;
  background: rgba(132, 243, 255, 0.12);
}

.password-toggle:focus-visible {
  outline: 2px solid rgba(132, 243, 255, 0.6);
  outline-offset: 2px;
}

.password-toggle svg {
  width: 20px;
  height: 20px;
}

@keyframes auth-in {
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
