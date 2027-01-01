<template>
  <div class="register-admin relative min-h-[100vh] w-full">
    <div class="back-img" :style="`background-image: url(${'/images/background-dance-1.jpg'})`"></div>
    <div class="z-10 absolute h-full w-full">
      <div class="relative h-full w-full">
        <div class="absolute top-[50%] left-[50%] translate-x-[-50%] translate-y-[-50%]">
          <div class="inputs-login-wrap">
            <Form @submit="createAdminUser" :validation-schema="schema" class="text-white text-[14px] text-right" dir="rtl">
              <div class="my-input min-w-[300px] mb-3">
                <div class="farsi text-right mb-2">
                  نام کاربری
                </div>
                <Field name="username" class="w-full py-2 px-3 rounded-lg farsi" />
                <ErrorMessage name="username" class="farsi text-[12px] text-[#c81543]" />
              </div>
              <div class="my-input mb-3">
                <div class="farsi text-right mb-2">
                  ایمیل
                </div>
                <Field name="email" type="email" class="w-full py-2 px-3 rounded-lg" />
                <ErrorMessage name="email" class="farsi text-[12px] text-[#c81543]" />
              </div>
              <div class="my-input mb-3">
                <div class="farsi text-right mb-2">
                  رمز عبور
                </div>
                <div class="password-field">
                  <Field name="password" :type="showPassword ? 'text' : 'password'" class="w-full py-2 px-3 rounded-lg" />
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
                <ErrorMessage name="password" class="farsi text-[12px] text-[#c81543]" />
              </div>
              <div class="my-input mb-3">
                <div class="farsi text-right mb-2">
                  تکرار رمز عبور
                </div>
                <div class="password-field">
                  <Field name="repeatPassword" :type="showRepeatPassword ? 'text' : 'password'" class="w-full py-2 px-3 rounded-lg" />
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
                <ErrorMessage name="repeatPassword" class="farsi text-[12px] text-[#c81543]" />
              </div>

              <div class="my-input mb-10">
                <div class="farsi text-right mb-2">
                  رمز عبور ادمین
                </div>
                <div class="password-field">
                  <Field name="adminPassword" :type="showAdminPassword ? 'text' : 'password'" class="w-full py-2 px-3 rounded-lg" />
                  <button
                    type="button"
                    class="password-toggle"
                    :aria-label="showAdminPassword ? 'Hide password' : 'Show password'"
                    :aria-pressed="showAdminPassword"
                    @click="showAdminPassword = !showAdminPassword"
                  >
                    <svg v-if="showAdminPassword" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
                    </svg>
                    <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                      <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                  </button>
                </div>
                <ErrorMessage name="adminPassword" class="farsi text-[12px] text-[#c81543]" />
              </div>
              <button
                :disabled="loadingPostApi"
                class="w-full h-[50px] bg-[#84f3ff45] hover:bg-[#84f3ff] farsi font-bold text-[17px] rounded-xl disabled:opacity-50 disabled:cursor-not-allowed">
                {{ loadingPostApi ? 'در حال ثبت نام...' : 'ثبت نام ادمین' }}
              </button>
              
              <div class="mt-4 text-center">
                <NuxtLink to="/login" class="farsi text-[#84f3ff] hover:text-[#84f3ff80] text-[14px]">
                  قبلاً ثبت نام کرده‌اید؟ وارد شوید
                </NuxtLink>
              </div>
            </Form>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useAPI } from "@/composables/useAPI"
import { Form, Field, ErrorMessage } from 'vee-validate';
import * as yup from 'yup';

definePageMeta({
  layout: "simple"
})

const router = useRouter()
const { toast } = useToast()
const showPassword = ref(false)
const showRepeatPassword = ref(false)
const showAdminPassword = ref(false)

const {
  getData,
  postData,
  updateData,
  deleteData,
  getDataServerSide,
  loadingGetApi,
  loadingPostApi,
  loadingDeleteApi
} = useAPI()

const schema = yup.object({
  username: yup.string().required("لطفن یک نام کاربری برای خودت انتخاب کن."),
  email: yup.string().email("لطفن ایمیل رو صحیح وارد کن").required("لطفن ایمیل خود را وارد کنید."),
  password: yup.string().required("لطفن رمز عبور تا 5 رقم انتخاب کن.").min(5, "لطفن رمز عبور رو تا 5 رقم انتخاب کن."),
  repeatPassword: yup.string()
    .required("برای اطمینان رمز عبورت رو تکرار کن.")
    .oneOf([yup.ref('password'), null], "رمز عبورها یکی نیست."),
  adminPassword: yup.string().required("لطفن رمز عبور ادمین را وارد کنید.").min(1, "رمز عبور ادمین الزامی است."),
});

const config = useRuntimeConfig()

function createAdminUser(data) {
  // Remove repeatPassword from the data before sending to backend
  const { repeatPassword, ...adminData } = data;
  
  console.log('Sending admin user data:', adminData);

  postData('/api/auth/register-admin', adminData).then((response) => {
    console.log('Admin registration successful:', response)
    toast.success('ثبت نام ادمین با موفقیت انجام شد!', { title: 'موفق' })
    router.push('/login')
  }).catch((err) => {
    console.error('Admin registration error:', err)
    toast.error(err.message || 'لطفن دوباره تلاش کنید.', { title: 'خطا در ثبت نام ادمین' })
  })
}
</script>

<style scoped>
.back-img {
  position: absolute;
  background-position: center;
  background-size: cover;
  width: 100%;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 0;
      filter: blur(8px);
    -webkit-filter: blur(8px);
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
</style>
