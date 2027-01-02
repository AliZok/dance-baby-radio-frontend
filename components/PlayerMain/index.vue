<script setup>
import storeSimple from "@/store/storeSimple"
import { buildGenreFilters, ensureGenreChildren } from "@/utils/genreFilters"
// import { useGlobalStore } from  "@/store/myPinia";

const { getRandomActiveMusic, getMusicById, isHostVoiceTrack, getRandomHostVoice } = useMusicAPI()
const {
    fetchLiveStation,
    ensureLiveStation,
    advanceLiveStation: claimNextLiveStation,
    subscribeLiveStation,
    getLiveElapsedSeconds,
    isLiveTrackExpired,
    liveRowIdentity,
    liveRowToTrack,
} = useLiveRadio()
const {
    getUserPlaylists,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    getTrackPlaylistIds,
    getPlaylistTracks,
    createPlaylist,
} = usePlaylistsAPI()
const { isLoggedIn } = useSupabase()
const { createFinishTime, getUTCnewFormat, createDateFromTime } = useGlobalFunctions()
const { toast } = useToast()
const { pauseSignal } = useMainPlayerBridge()
const { releaseIntroCover } = useIntroGate()
const { desiredMode, actualMode, modeBusy, wantLive } = usePlaybackMode()
const visualizerGeneration = ref(0)


// createDateFromTime("00:10:10")

const myMusic = ref(null);
const myMusicSupport = ref(null);
const originAudio = ref(false)
const currentTime = ref(0);
const duration = ref(0);
const coverMusic = ref('')
const isCoverLoaded = ref(false)
const currentOriginTrack = ref(null)
const currentSupportTrack = ref(null)
const genres = ref([])
const isLoading = ref(true)
const isAudioReady = ref(false)
const route = useRoute()
const router = useRouter()
const isLiveMode = ref(false)
const liveBusy = ref(false)
const isNextLoading = ref(false)
let stopLiveSubscription = null
let lastAppliedLiveIdentity = ''
let liveFailCount = 0
let liveAdvanceBusy = false
let liveAdvanceQueued = false
const notShowing = ref(true)
watch(notShowing, (hidden) => {
    storeSimple.value.mobileChromeVisible = !hidden
}, { immediate: true })
const letsGoModal = ref(true)
const autoPlayAfterLogin = ref(false)
const videoElement = ref(null)
const volume = ref(100)
const boxWrapper = ref(null)
const voiceControlItem = ref(null)
const playerBox = ref(null)
const shouldShowVideo = ref(false)
const videoLoaded = ref(false)

const getCustomTrackFromRoute = () => {
    let audio = route.query.audio || route.query.link || route.query.url;
    let title = route.query.title || route.query.name || '';
    let artist = route.query.artist || route.query.musician || route.query.author || '';
    let cover = route.query.cover || '';

    const slug = route.params.slug;
    if (!audio && Array.isArray(slug) && slug.length > 0) {
        const protocolIndex = slug.findIndex(item => item.startsWith('http:') || item.startsWith('https:'));
        
        if (protocolIndex !== -1) {
            if (protocolIndex > 0) {
                title = decodeURIComponent(slug[0]);
            }
            if (protocolIndex > 1) {
                artist = decodeURIComponent(slug[1]);
            }
            
            const protocol = slug[protocolIndex];
            const restOfUrl = slug.slice(protocolIndex + 1);
            
            let pathPart = restOfUrl.join('/');
            while (pathPart.startsWith('/')) {
                pathPart = pathPart.substring(1);
            }
            audio = `${protocol}//${pathPart}`;
        } else {
            const lastSegment = slug[slug.length - 1];
            if (lastSegment && (lastSegment.includes('.') || lastSegment.startsWith('http'))) {
                audio = slug.join('/');
            }
        }
    }

    if (audio) {
        if (audio.startsWith('https:/') && !audio.startsWith('https://')) {
            audio = audio.replace('https:/', 'https://');
        } else if (audio.startsWith('http:/') && !audio.startsWith('http://')) {
            audio = audio.replace('http:/', 'http://');
        }

        return {
            title: title || 'Music Link',
            artist: artist || '',
            audio: audio,
            cover: cover || '',
            genre: 'custom',
            duration: '00:00:00'
        };
    }
    return null;
}

// Dedicated track link: /track/[id] — id is the musics row id.
const getDedicatedTrackId = () => {
    const raw = route.params.id
    const id = Number(Array.isArray(raw) ? raw[0] : raw)
    return Number.isInteger(id) && id > 0 ? id : null
}

createFinishTime("00:10:10")
getUTCnewFormat()

const retryAudioWithoutCors = (audioElement) => {
    if (!audioElement || audioElement.dataset.corsFallback === '1') return false
    if (audioElement.crossOrigin !== 'anonymous') return false

    const src = audioElement.getAttribute('src')
    if (!src) return false

    audioElement.dataset.corsFallback = '1'
    audioElement.removeAttribute('crossorigin')
    audioElement.crossOrigin = null
    audioElement.src = src
    audioElement.preload = 'auto'
    audioElement.load()
    return true
}

const absoluteAudioUrl = (url) => {
    if (!url) return ''
    try {
        return new URL(url, typeof window !== 'undefined' ? window.location.href : 'https://dance-baby-radio.com').href
    } catch {
        return url
    }
}

const elementHoldsTrack = (audioElement, track) => {
    if (!audioElement || !track?.audio) return false
    const nextSrc = absoluteAudioUrl(track.audio)
    return audioElement.src === nextSrc ||
        audioElement.currentSrc === nextSrc ||
        audioElement.src === track.audio ||
        audioElement.currentSrc === track.audio
}

const setAudioSource = (audioElement, track) => {
    if (!audioElement || !track?.audio) return

    if (elementHoldsTrack(audioElement, track)) return

    audioElement.dataset.corsFallback = ''
    audioElement.crossOrigin = 'anonymous'
    audioElement.src = track.audio
    audioElement.preload = 'auto'
    audioElement.load()
}

const abortAudioElementLoad = (audioElement) => {
    if (!audioElement) return
    try {
        audioElement.pause()
        audioElement.removeAttribute('src')
        audioElement.load()
    } catch (error) {
        console.warn('Failed to abort audio load:', error)
    }
}

// Keywords of the currently active genre filters (e.g. ["electronic", "relax"]), passed straight
// to the `get_random_track` Postgres function so filtering happens in the database, not in the browser.
const activeGenreFilters = computed(() => buildGenreFilters(genres.value))

// When set, the player queues only tracks from this playlist instead of the radio RPC.
const activePlaybackPlaylist = ref(null)
const activePlaylistTracks = ref([])
const playlistPlayBusy = ref(false)

// Host voices: Ali's own voice drops in randomly among the music, roughly
// every 10 tracks. The interval is DYNAMIC — a fresh target is rolled
// between 7 and 13 music tracks after each voice (and at startup, so a
// voice never opens the session). Radio/random mode only: never in
// playlist, live, dedicated-track or custom-link playback.
const HOST_VOICE_MIN_TRACKS = 7
const HOST_VOICE_MAX_TRACKS = 13
const rollHostVoiceTarget = () =>
    HOST_VOICE_MIN_TRACKS + Math.floor(Math.random() * (HOST_VOICE_MAX_TRACKS - HOST_VOICE_MIN_TRACKS + 1))
let musicTracksSinceHostVoice = 0
let hostVoiceTarget = rollHostVoiceTarget()
let lastHostVoiceId = null

const isHostVoiceEligible = () =>
    !isLiveMode.value &&
    !activePlaybackPlaylist.value &&
    !getDedicatedTrackId() &&
    !getCustomTrackFromRoute()

const currentTrackIsHostVoice = () =>
    isHostVoiceTrack(originAudio.value ? currentSupportTrack.value : currentOriginTrack.value)

const pickTrackFromActivePlaylist = (excludeTrack = null) => {
    const tracks = (activePlaylistTracks.value || []).filter((track) => track?.audio)
    if (!tracks.length) return null

    const candidates = excludeTrack?.id
        ? tracks.filter((track) => track.id !== excludeTrack.id)
        : tracks
    const pool = candidates.length ? candidates : tracks
    return pool[Math.floor(Math.random() * pool.length)]
}

// Asks the database for one random active track matching the active genres (see get_random_track SQL function).
// If a playlist is active, picks only from that playlist's tracks.
async function getRandomNumber() {
    let selected = null

    if (activePlaybackPlaylist.value && activePlaylistTracks.value.length) {
        selected = pickTrackFromActivePlaylist(currentSupportTrack.value)
    } else {
        const { data } = await getRandomActiveMusic({
            genreFilters: activeGenreFilters.value,
            excludeTrack: currentSupportTrack.value,
        })
        selected = data
    }

    if (!selected) return null

    currentOriginTrack.value = selected
    storeSimple.value.currentOriginTrack = selected
    setAudioSource(myMusic.value, selected)
    return selected
}

async function getRandomNumberSupport() {
    let selected = null

    if (activePlaybackPlaylist.value && activePlaylistTracks.value.length) {
        selected = pickTrackFromActivePlaylist(currentOriginTrack.value)
    } else {
        const { data } = await getRandomActiveMusic({
            genreFilters: activeGenreFilters.value,
            excludeTrack: currentOriginTrack.value,
        })
        selected = data
    }

    if (!selected) return null

    currentSupportTrack.value = selected
    storeSimple.value.currentSupportTrack = selected
    setAudioSource(myMusicSupport.value, selected)
    return selected
}


const PLAYBACK_TIMEOUT_MS = 10000
const LOADING_SKIP_TIMEOUT_MS = 10000
const LOADING_SKIP_DEBOUNCE_MS = 400
const MAX_CONSECUTIVE_AUTO_SKIPS = 5
const PLAYBACK_CANCELLED_ERROR = 'Playback attempt cancelled'

let playAttemptId = 0
let loadingSkipTimer = null
let lastLoadingSkipAt = 0
let consecutiveAutoSkips = 0

let playerInitResolve = null
const playerInitPromise = new Promise((resolve) => {
    playerInitResolve = resolve
})

const isCancelledPlaybackError = (error) => error?.message === PLAYBACK_CANCELLED_ERROR

const bumpPlayAttempt = () => {
    playAttemptId += 1
}

const clearLoadingSkipTimer = () => {
    if (loadingSkipTimer != null) {
        clearTimeout(loadingSkipTimer)
        loadingSkipTimer = null
    }
}

const armLoadingSkipTimer = () => {
    clearLoadingSkipTimer()
    if (letsGoModal.value || !isLoading.value) return
    loadingSkipTimer = setTimeout(() => {
        skipToNextBecauseLoadingStuck()
    }, LOADING_SKIP_TIMEOUT_MS)
}

function skipToNextBecauseLoadingStuck() {
    if (letsGoModal.value || !isLoading.value) return
    if (isSeeking.value) {
        armLoadingSkipTimer()
        return
    }
    forcePlayNextAfterLoadFailure()
}

function forcePlayNextAfterLoadFailure() {
    if (letsGoModal.value) return
    const now = Date.now()
    if (now - lastLoadingSkipAt < LOADING_SKIP_DEBOUNCE_MS) return
    lastLoadingSkipAt = now
    bumpPlayAttempt()
    if (isLiveMode.value) {
        liveFailCount += 1
        console.warn('Live track failed to load — retrying station')
        if (liveFailCount >= 2) {
            liveFailCount = 0
            advanceSharedLiveStation({ force: true })
            return
        }
        playLiveStation()
        return
    }
    consecutiveAutoSkips += 1
    if (consecutiveAutoSkips > MAX_CONSECUTIVE_AUTO_SKIPS) {
        // Several tracks in a row failed to load (likely connection trouble):
        // stop instead of skipping forever. Pressing play/next starts fresh.
        consecutiveAutoSkips = 0
        clearLoadingSkipTimer()
        isLoading.value = false
        isNextLoading.value = false
        storeSimple.value.isPlaying = false
        try {
            myMusic.value?.pause()
            myMusicSupport.value?.pause()
        } catch {
            // ignore
        }
        toast.error('Tracks are taking too long to load. Check your connection and press play again.', { title: 'Player' })
        return
    }
    console.warn(`Loading took more than ${LOADING_SKIP_TIMEOUT_MS / 1000}s — playing next track`)
    playNextMusic({ force: true })
}

const waitForAudioReady = (audioElement, timeoutMs = PLAYBACK_TIMEOUT_MS) => {
    return new Promise((resolve, reject) => {
        const attemptId = playAttemptId
        const isStale = () => attemptId !== playAttemptId

        if (!audioElement) {
            reject(new Error('Audio element not ready'))
            return
        }

        if (isStale()) {
            reject(new Error(PLAYBACK_CANCELLED_ERROR))
            return
        }

        if (audioElement.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
            resolve()
            return
        }

        // The element may have already failed its load while it was the idle
        // (preloading) buffer — typically a CORS block. Nobody was awaiting it back
        // then, so its `error` already fired and will not fire again. Recover right
        // now instead of waiting for a canplay event that will never come.
        if (audioElement.error && !retryAudioWithoutCors(audioElement)) {
            reject(new Error('Audio failed to load'))
            return
        }

        let timeoutId

        const cleanup = () => {
            clearTimeout(timeoutId)
            audioElement.removeEventListener('canplay', onCanPlay)
            audioElement.removeEventListener('canplaythrough', onCanPlay)
            audioElement.removeEventListener('error', onError)
        }

        const onCanPlay = () => {
            cleanup()
            if (isStale()) {
                reject(new Error(PLAYBACK_CANCELLED_ERROR))
                return
            }
            resolve()
        }

        const onError = () => {
            if (isStale()) {
                cleanup()
                reject(new Error(PLAYBACK_CANCELLED_ERROR))
                return
            }
            if (retryAudioWithoutCors(audioElement)) {
                audioElement.addEventListener('canplay', onCanPlay, { once: true })
                audioElement.addEventListener('canplaythrough', onCanPlay, { once: true })
                audioElement.addEventListener('error', onError, { once: true })
                return
            }
            // The no-CORS fallback may have just been started by the buffer-level
            // recovery listener. While that fallback load is still in flight, keep
            // waiting for canplay instead of failing the track.
            if (audioElement.dataset.corsFallback === '1' && !audioElement.error) {
                audioElement.addEventListener('canplay', onCanPlay, { once: true })
                audioElement.addEventListener('canplaythrough', onCanPlay, { once: true })
                audioElement.addEventListener('error', onError, { once: true })
                return
            }
            cleanup()
            reject(new Error('Audio failed to load'))
        }

        timeoutId = setTimeout(() => {
            cleanup()
            if (isStale()) {
                reject(new Error(PLAYBACK_CANCELLED_ERROR))
                return
            }
            reject(new Error(`Audio loading timed out after ${timeoutMs / 1000} seconds`))
        }, timeoutMs)

        audioElement.addEventListener('canplay', onCanPlay, { once: true })
        audioElement.addEventListener('canplaythrough', onCanPlay, { once: true })
        audioElement.addEventListener('error', onError, { once: true })
    })
}

const INTRO_MIN_BUFFER_SECONDS = 6
const INTRO_WAIT_TIMEOUT_MS = 25000

const getBufferedAhead = (audioElement) => {
    if (!audioElement?.buffered || audioElement.buffered.length === 0) return 0
    const now = audioElement.currentTime || 0
    for (let i = 0; i < audioElement.buffered.length; i++) {
        const start = audioElement.buffered.start(i)
        const end = audioElement.buffered.end(i)
        if (now >= start && now <= end) return end - now
    }
    return 0
}

const isBufferedEnoughToPlayInstantly = (audioElement) => {
    if (!audioElement) return false
    if (audioElement.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) return true
    const ahead = getBufferedAhead(audioElement)
    const duration = audioElement.duration
    if (Number.isFinite(duration) && duration > 0 && ahead >= Math.max(0, duration - 0.15)) return true
    return ahead >= INTRO_MIN_BUFFER_SECONDS
}

const waitUntilIntroAudioPlayable = (audioElement, timeoutMs = INTRO_WAIT_TIMEOUT_MS) => {
    return new Promise((resolve, reject) => {
        if (!audioElement) {
            reject(new Error('Audio element not ready'))
            return
        }

        if (isBufferedEnoughToPlayInstantly(audioElement)) {
            resolve()
            return
        }

        let timeoutId
        let pollId
        let lastAhead = -1
        let stalledMs = 0

        const cleanup = () => {
            clearTimeout(timeoutId)
            clearInterval(pollId)
            audioElement.removeEventListener('progress', onProgress)
            audioElement.removeEventListener('canplaythrough', onProgress)
            audioElement.removeEventListener('error', onError)
        }

        const onProgress = () => {
            if (isBufferedEnoughToPlayInstantly(audioElement)) {
                cleanup()
                resolve()
            }
        }

        const onError = () => {
            if (retryAudioWithoutCors(audioElement)) {
                audioElement.addEventListener('error', onError, { once: true })
                return
            }
            // Same cooperation as waitForAudioReady: the buffer-level recovery
            // listener may have just started the no-CORS fallback load — keep
            // listening if that load is still in flight.
            if (audioElement.dataset.corsFallback === '1' && !audioElement.error) {
                audioElement.addEventListener('error', onError, { once: true })
                return
            }
            cleanup()
            reject(new Error('Audio failed to load'))
        }

        pollId = setInterval(() => {
            const ahead = getBufferedAhead(audioElement)
            if (isBufferedEnoughToPlayInstantly(audioElement)) {
                cleanup()
                resolve()
                return
            }
            // Browser stopped preloading (common after ~2–4s until play()).
            // Only accept stall if we already have a real startable buffer.
            if (ahead > 0.25 && Math.abs(ahead - lastAhead) < 0.05) {
                stalledMs += 250
                if (stalledMs >= 1500 && audioElement.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA && ahead >= 2) {
                    cleanup()
                    resolve()
                }
            } else {
                stalledMs = 0
            }
            lastAhead = ahead
        }, 250)

        timeoutId = setTimeout(() => {
            cleanup()
            if (isBufferedEnoughToPlayInstantly(audioElement) || (audioElement.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA && getBufferedAhead(audioElement) >= 2)) {
                resolve()
            } else {
                reject(new Error('Intro audio buffering timed out'))
            }
        }, timeoutMs)

        audioElement.addEventListener('progress', onProgress)
        audioElement.addEventListener('canplaythrough', onProgress)
        audioElement.addEventListener('error', onError, { once: true })
    })
}

const attemptPlayAudio = async (audioElement) => {
    await waitForAudioReady(audioElement)
    audioElement.muted = false
    await audioElement.play()
    updateVolume()

    if (audioElement.paused) {
        throw new Error('Playback did not start')
    }
}

const onPlaybackSuccess = (useSupportTrack) => {
    consecutiveAutoSkips = 0
    isLoading.value = false
    storeSimple.value.isPlaying = true
    visualizerGeneration.value += 1
    updateMediaSession('playing')

    const activeElement = useSupportTrack ? myMusicSupport.value : myMusic.value
    if (activeElement && activeElement.duration) {
        duration.value = activeElement.duration
    }

    const newCover = useSupportTrack ? currentSupportTrack.value?.cover : currentOriginTrack.value?.cover
    if (newCover !== coverMusic.value) {
        isCoverLoaded.value = false
        coverMusic.value = newCover
    }
}

const ensureTracksSelected = async () => {
    if (isLiveMode.value) {
        return !!currentOriginTrack.value?.audio
    }
    if (!currentOriginTrack.value) await getRandomNumber()
    if (!currentSupportTrack.value) await getRandomNumberSupport()
    return !!currentOriginTrack.value?.audio
}

const isPaused = ref(false)

const playAudio = async () => {
    isPaused.value = false
    try {
        if (isLiveMode.value) {
            await playLiveStation()
            return
        }
        if (!(await ensureTracksSelected())) {
            throw new Error('No tracks available')
        }

        await playBetter()
        checkGenreAndSetupVideo()
    } catch (error) {
        if (isCancelledPlaybackError(error)) return
        console.error('playAudio failed:', error)
        if (error?.message === 'No tracks available') {
            isLoading.value = false
            return
        }
        forcePlayNextAfterLoadFailure()
    }
}

const prefetchIdleBuffer = () => {
    if (isLiveMode.value) return
    if (originAudio.value) getRandomNumber()
    else getRandomNumberSupport()
}

const hasStartedPlaybackOnce = ref(false)

async function playBetter() {
    if (isLiveMode.value) {
        await playLiveStation()
        return
    }

    const playingSupport = originAudio.value
    const activeElement = playingSupport ? myMusicSupport.value : myMusic.value
    const activeTrack = playingSupport ? currentSupportTrack.value : currentOriginTrack.value
    const idleAlreadyLoaded = playingSupport
        ? elementHoldsTrack(myMusic.value, currentOriginTrack.value)
        : elementHoldsTrack(myMusicSupport.value, currentSupportTrack.value)
    const isFirstPlay = !hasStartedPlaybackOnce.value
    hasStartedPlaybackOnce.value = true

    if (!activeTrack?.audio) {
        throw new Error(playingSupport ? 'No support track selected' : 'No origin track selected')
    }

    setAudioSource(activeElement, activeTrack)

    try {
        seekAudio()
        await attemptPlayAudio(activeElement)
        onPlaybackSuccess(playingSupport)
    } catch (error) {
        if (isCancelledPlaybackError(error)) throw error
        console.error(playingSupport ? 'myMusicSupport not loaded...' : 'myMusic not loaded...', error)
        throw error
    }

    if (!isFirstPlay || !idleAlreadyLoaded) prefetchIdleBuffer()
}


const getAbsoluteUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
        return url;
    }
    if (typeof window !== 'undefined') {
        return window.location.origin + (url.startsWith('/') ? '' : '/') + url;
    }
    return url;
};

function updateMediaMetadata() {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;

    const track = originAudio.value ? currentSupportTrack.value : currentOriginTrack.value;
    if (!track) return;

    navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || 'Dance Baby Radio',
        artist: track.artist || '',
        album: 'Dance Baby Radio',
        artwork: track.cover ? [
            { src: getAbsoluteUrl(track.cover), sizes: '96x96', type: 'image/jpeg' },
            { src: getAbsoluteUrl(track.cover), sizes: '128x128', type: 'image/jpeg' },
            { src: getAbsoluteUrl(track.cover), sizes: '192x192', type: 'image/jpeg' },
            { src: getAbsoluteUrl(track.cover), sizes: '256x256', type: 'image/jpeg' },
            { src: getAbsoluteUrl(track.cover), sizes: '384x384', type: 'image/jpeg' },
            { src: getAbsoluteUrl(track.cover), sizes: '512x512', type: 'image/jpeg' },
        ] : [
            { src: getAbsoluteUrl('/images/background-dance-1.jpg'), sizes: '512x512', type: 'image/jpeg' }
        ]
    });
}

const updatePlaybackPosition = () => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;

    const activeElement = originAudio.value ? myMusicSupport.value : myMusic.value;
    if (activeElement && activeElement.duration && !isNaN(activeElement.duration)) {
        try {
            navigator.mediaSession.setPositionState({
                duration: activeElement.duration,
                playbackRate: activeElement.playbackRate || 1.0,
                position: activeElement.currentTime || 0
            });
        } catch (error) {
            console.error('Error setting mediaSession position state:', error);
        }
    }
};

function updateMediaSession(state) {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;

    if (state === 'playing') {
        navigator.mediaSession.playbackState = 'playing';
        updateMediaMetadata();
        updatePlaybackPosition();
    } else {
        navigator.mediaSession.playbackState = 'paused';
    }
}

const pauseAudio = async ({ keepLoading = false } = {}) => {
    isPaused.value = true
    storeSimple.value.isPlaying = false
    if (!keepLoading) isLoading.value = false

    // Never seek on pause. Assigning currentTime after a live join-seek can
    // finish asynchronously and resume playback through Web Audio.
    try {
        myMusic.value?.pause()
        myMusicSupport.value?.pause()
    } catch (error) {
        console.warn('pauseAudio failed:', error)
    }

    updateMediaSession('paused')
    videoElement.value?.pause()
}

watch(pauseSignal, (value, oldValue) => {
    if (!value || value === oldValue) return
    pauseAudio()
})

// Simply resumes the already-loaded, already-selected track (no new track picked, no API call) —
// used when the user pauses and then presses play again on the same track.
const resumeAudio = async () => {
    isPaused.value = false
    isLoading.value = true
    try {
        if (isLiveMode.value) {
            await playLiveStation()
            return
        }
        const activeElement = originAudio.value ? myMusicSupport.value : myMusic.value
        seekAudio()
        await attemptPlayAudio(activeElement)
        isPaused.value = false
        onPlaybackSuccess(originAudio.value)
        checkGenreAndSetupVideo()
    } catch (error) {
        if (isCancelledPlaybackError(error)) return
        console.error('resumeAudio failed:', error)
        forcePlayNextAfterLoadFailure()
    }
}

const playMusic = async () => {
    // Keep the intro modal mounted while the Enjoy Music explosion plays.
    // The music starts right away underneath it; the modal hides itself
    // after 3.1s, and this unmounts it at the same moment. When the modal
    // was not open (e.g. autoplay after login, cover click), nothing waits.
    if (letsGoModal.value) {
        setTimeout(() => { letsGoModal.value = false }, 3100)
    }
    releaseIntroCover()

    if (storeSimple.value.isPlaying) {
        await pauseAudio()
        return
    }

    const audioReadyForInstantPlay = isBufferedEnoughToPlayInstantly(myMusic.value)
    if (!currentOriginTrack.value || !audioReadyForInstantPlay) {
        isLoading.value = true
    } else {
        isLoading.value = false
    }

    await playerInitPromise

    if (!(await ensureTracksSelected())) {
        toast.warning('No music available', { title: 'Player' })
        isLoading.value = false
        return
    }

    if (isPaused.value) {
        await resumeAudio()
    } else if (wantLive.value) {
        await enterLiveMode()
    } else {
        if (!audioReadyForInstantPlay) isLoading.value = true
        await playAudio()
    }
}

defineExpose({ playMusic })

const isEmpty = ref(false)
const isRepeat = ref(false)

const toggleRepeat = () => {
    // A host voice is a one-off interlude — it never repeats.
    if (currentTrackIsHostVoice()) return
    isRepeat.value = !isRepeat.value
    if (isRepeat.value) {
        toast.info('This track will repeat when it ends.', { title: 'Repeat on' })
    } else {
        toast.info('Repeat off — next track will play as usual.', { title: 'Repeat off' })
    }
}

const getActiveAudio = () => (originAudio.value ? myMusicSupport.value : myMusic.value)

const syncDurationFromActive = () => {
    const activeElement = getActiveAudio()
    if (activeElement?.duration && !isNaN(activeElement.duration)) {
        duration.value = activeElement.duration
    }
}

const nextOrRepeat = () => {
    if (isLiveMode.value) {
        advanceSharedLiveStation({ force: true })
        return
    }
    if (isRepeat.value && !currentTrackIsHostVoice()) {
        goToStart()
        playAudio();
    } else {
        playNextMusic()
    }
}

const onOriginEnded = () => {
    if (!originAudio.value) nextOrRepeat()
}

const onSupportEnded = () => {
    if (originAudio.value) nextOrRepeat()
}

const playbackHistory = ref([])

const playPreviousMusic = async () => {
    if (isLiveMode.value) return
    if (currentTime.value > 3) {
        goToStart();
        const activeElement = originAudio.value ? myMusicSupport.value : myMusic.value;
        if (activeElement) {
            activeElement.currentTime = 0;
            if (storeSimple.value.isPlaying) {
                try {
                    await attemptPlayAudio(activeElement);
                } catch (e) {
                    console.error(e);
                }
            }
        }
        return;
    }

    if (playbackHistory.value.length === 0) {
        goToStart();
        return;
    }

    bumpPlayAttempt()
    pauseAudio({ keepLoading: true });
    isLoading.value = true;
    armLoadingSkipTimer()

    const prevTrack = playbackHistory.value.pop();

    if (originAudio.value) {
        currentSupportTrack.value = prevTrack;
        storeSimple.value.currentSupportTrack = prevTrack;
        setAudioSource(myMusicSupport.value, prevTrack);
    } else {
        currentOriginTrack.value = prevTrack;
        storeSimple.value.currentOriginTrack = prevTrack;
        setAudioSource(myMusic.value, prevTrack);
    }

    goToStart();

    try {
        const activeElement = originAudio.value ? myMusicSupport.value : myMusic.value;
        await attemptPlayAudio(activeElement);
        onPlaybackSuccess(originAudio.value);
        checkGenreAndSetupVideo();
    } catch (error) {
        if (isCancelledPlaybackError(error)) return
        console.error('playPreviousMusic failed:', error);
        forcePlayNextAfterLoadFailure();
    }
}

const playNextMusic = async ({ force = false } = {}) => {
    if (isLiveMode.value) return
    // While a Next is still settling, block further presses. `force` lets the
    // stuck-loading recovery keep advancing even if a previous Next is pending.
    if (isNextLoading.value && !force) return
    if (!force) consecutiveAutoSkips = 0
    isNextLoading.value = true
    bumpPlayAttempt()
    isEmpty.value = true

    const leavingElement = originAudio.value ? myMusicSupport.value : myMusic.value
    try {
        leavingElement?.pause()
    } catch {
        // ignore
    }

    isLoading.value = true
    armLoadingSkipTimer()

    const currentTrack = originAudio.value ? currentSupportTrack.value : currentOriginTrack.value
    if (currentTrack && !isHostVoiceTrack(currentTrack)) {
        if (playbackHistory.value.length === 0 || playbackHistory.value[playbackHistory.value.length - 1].id !== currentTrack.id) {
            playbackHistory.value.push(currentTrack)
            if (playbackHistory.value.length > 20) {
                playbackHistory.value.shift()
            }
        }
    }

    // Host-voice interlude: count finished/skipped MUSIC tracks in radio
    // mode; when the rolled target is reached, swap the incoming (idle)
    // slot for a random host voice, then re-roll the next interval.
    // Any failure (no voices yet, fetch error) just keeps the music.
    if (isHostVoiceEligible() && currentTrack && !isHostVoiceTrack(currentTrack)) {
        musicTracksSinceHostVoice += 1
        if (musicTracksSinceHostVoice >= hostVoiceTarget) {
            musicTracksSinceHostVoice = 0
            hostVoiceTarget = rollHostVoiceTarget()
            try {
                const { data: voice } = await getRandomHostVoice(lastHostVoiceId)
                if (voice?.audio) {
                    lastHostVoiceId = voice.id
                    isRepeat.value = false
                    if (originAudio.value) {
                        currentOriginTrack.value = voice
                        storeSimple.value.currentOriginTrack = voice
                        setAudioSource(myMusic.value, voice)
                    } else {
                        currentSupportTrack.value = voice
                        storeSimple.value.currentSupportTrack = voice
                        setAudioSource(myMusicSupport.value, voice)
                    }
                }
            } catch (error) {
                console.warn('Host voice pick failed, continuing with music:', error)
            }
        }
    }

    originAudio.value = !originAudio.value
    isEmpty.value = false
    isPaused.value = false
    currentTime.value = 0
    seekAudio()
    await playAudio()

    // Once this attempt settles (audio audible or a recovery already took
    // over), release the Next button lock — but never while a newer forced
    // recovery is still loading.
    if (!isLoading.value) isNextLoading.value = false
}

// The Next button stays locked until the requested track's fate is known. Clear
// the flag as soon as loading settles, regardless of which path cleared it.
watch(isLoading, (loading) => {
    if (!loading) isNextLoading.value = false
})

const stopLiveSync = () => {
    if (stopLiveSubscription) {
        stopLiveSubscription()
        stopLiveSubscription = null
    }
    lastAppliedLiveIdentity = ''
    liveFailCount = 0
    liveAdvanceBusy = false
    liveAdvanceQueued = false
}

const seekLiveAudioToElapsed = (row) => {
    const audioElement = myMusic.value
    if (!audioElement) return 'missing'

    const elapsed = getLiveElapsedSeconds(row?.startedAt)
    const mediaDuration = audioElement.duration
    if (Number.isFinite(mediaDuration) && mediaDuration > 0 && elapsed >= Math.max(0.4, mediaDuration - 0.35)) {
        return 'ended'
    }

    const target = elapsed > 0.4 ? elapsed : 0
    if (Math.abs((audioElement.currentTime || 0) - target) > 0.35) {
        audioElement.currentTime = target
    }
    currentTime.value = audioElement.currentTime || target
    if (Number.isFinite(mediaDuration) && mediaDuration > 0) {
        duration.value = mediaDuration
    }
    return 'ok'
}

const applyLiveRow = async (row, { play = true } = {}) => {
    const track = liveRowToTrack(row)
    if (!track) return false

    originAudio.value = false
    currentOriginTrack.value = track
    storeSimple.value.currentOriginTrack = track
    setAudioSource(myMusic.value, track)
    lastAppliedLiveIdentity = liveRowIdentity(row)

    await waitForAudioReady(myMusic.value)
    const seekResult = seekLiveAudioToElapsed(row)
    if (seekResult === 'ended') return 'ended'

    updateVolume()
    if (play && !isPaused.value) {
        await attemptPlayAudio(myMusic.value)
        liveFailCount = 0
        onPlaybackSuccess(false)
        checkGenreAndSetupVideo()
    }
    return 'ok'
}

const onLiveStationChange = async (row) => {
    if (!isLiveMode.value || !row) return

    const identity = liveRowIdentity(row)
    if (identity && identity === lastAppliedLiveIdentity) {
        if (isPaused.value || !myMusic.value || isSeeking.value) return
        const elapsed = getLiveElapsedSeconds(row.startedAt)
        const drift = Math.abs((myMusic.value.currentTime || 0) - elapsed)
        if (drift <= 2.5) return
        const seekResult = seekLiveAudioToElapsed(row)
        if (seekResult === 'ended') {
            await advanceSharedLiveStation({ force: true })
            return
        }
        if (!myMusic.value.paused) {
            await myMusic.value.play().catch(() => {})
            updateVolume()
        }
        return
    }

    bumpPlayAttempt()
    isLoading.value = true
    try {
        const applied = await applyLiveRow(row, { play: !isPaused.value })
        if (applied === 'ended') {
            await advanceSharedLiveStation({ force: true })
        }
    } catch (error) {
        if (isCancelledPlaybackError(error)) return
        console.error('onLiveStationChange failed:', error)
        forcePlayNextAfterLoadFailure()
    }
}

const playLiveStation = async () => {
    isPaused.value = false
    isLoading.value = true
    originAudio.value = false
    try {
        const row = await ensureLiveStation({
            excludeTrack: currentOriginTrack.value,
        })
        if (!row?.audio) {
            throw new Error('No live station')
        }
        const applied = await applyLiveRow(row, { play: true })
        if (applied === 'ended') {
            await advanceSharedLiveStation({ force: true })
        }
    } catch (error) {
        if (isCancelledPlaybackError(error)) return
        console.error('playLiveStation failed:', error)
        if (error?.message === 'No live station') {
            isLoading.value = false
            toast.warning('Live radio is unavailable right now.', { title: 'Live' })
            return
        }
        forcePlayNextAfterLoadFailure()
    }
}

const advanceSharedLiveStation = async ({ force = false } = {}) => {
    if (!isLiveMode.value) return
    if (liveAdvanceBusy) {
        liveAdvanceQueued = true
        return
    }

    liveAdvanceBusy = true
    bumpPlayAttempt()
    isLoading.value = true
    try {
        let guard = 0
        do {
            liveAdvanceQueued = false
            guard += 1
            if (guard > 4) break

            const current = await fetchLiveStation()
            if (!force && current && !isLiveTrackExpired(current)) {
                const applied = await applyLiveRow(current, { play: !isPaused.value })
                if (applied !== 'ended') break
            }

            const nextRow = await claimNextLiveStation({
                currentRow: current,
                excludeTrack: currentOriginTrack.value,
            })
            if (!nextRow?.audio) break

            lastAppliedLiveIdentity = ''
            const applied = await applyLiveRow(nextRow, { play: !isPaused.value })
            if (applied === 'ended') {
                force = true
                liveAdvanceQueued = true
            }
        } while (liveAdvanceQueued && isLiveMode.value)
    } catch (error) {
        if (isCancelledPlaybackError(error)) return
        console.error('advanceSharedLiveStation failed:', error)
        forcePlayNextAfterLoadFailure()
    } finally {
        liveAdvanceBusy = false
        if (liveAdvanceQueued && isLiveMode.value) {
            liveAdvanceQueued = false
            advanceSharedLiveStation({ force: true })
        }
    }
}

const enterLiveMode = async () => {
    if (isLiveMode.value) {
        actualMode.value = 'live'
        return
    }

    activePlaybackPlaylist.value = null
    activePlaylistTracks.value = []
    // Genre filters do not apply in live mode (station draws from a fixed genre
    // pool), so drop the open dropdown together with the hidden GENRE button.
    openGenres.value = false
    expandedGenre.value = null
    originAudio.value = false
    isRepeat.value = false
    isPaused.value = false
    isLiveMode.value = true
    actualMode.value = 'live'
    lastAppliedLiveIdentity = ''
    bumpPlayAttempt()
    isLoading.value = true

    try {
        myMusic.value?.pause()
        myMusicSupport.value?.pause()
    } catch {
        // ignore
    }
    abortAudioElementLoad(myMusicSupport.value)

    stopLiveSync()
    await playLiveStation()
    stopLiveSubscription = subscribeLiveStation((row) => {
        if (!isLiveMode.value || !row) return
        if (isLiveTrackExpired(row)) {
            advanceSharedLiveStation({ force: true })
            return
        }
        onLiveStationChange(row)
    })

    toast.info('', { title: 'Live radio' })
}

const exitLiveMode = async () => {
    if (!isLiveMode.value) return
    isLiveMode.value = false
    actualMode.value = 'random'
    stopLiveSync()
    await returnToMainRandom({ silent: true })
    toast.info('You can change tracks.', { title: 'Random radio' })
}

const formatTime = (value) => {
    const totalSeconds = Math.max(0, Number(value) || 0);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
};

const isSeeking = ref(false);

const onSliderInput = () => {
    if (isLiveMode.value) return
    isSeeking.value = true;
    currentTime.value = Number(currentTime.value) || 0;
};

const onSliderChange = () => {
    if (isLiveMode.value) return
    currentTime.value = Number(currentTime.value) || 0;
    seekAudio();
    isSeeking.value = false;
};

const FADE_OUT_SECONDS = 4

// Fades only the real audio output (element.volume). Never touches the UI volume slider.
const getEndFadeMultiplier = (audioElement) => {
    const trackLength = audioElement?.duration
    if (!trackLength || isNaN(trackLength)) return 1

    const remaining = trackLength - (audioElement.currentTime || 0)
    if (remaining >= FADE_OUT_SECONDS) return 1
    if (remaining <= 0) return 0
    // Raised-cosine ramp, same as the Flutter app: gentle at the start of
    // the fade and gentle at the landing, so the last 4 seconds melt away
    // instead of dropping off a cliff.
    const t = remaining / FADE_OUT_SECONDS
    return 0.5 + 0.5 * Math.cos(Math.PI * (1 - t))
}

const maybeAdvanceLiveIfFinished = () => {
    if (!isLiveMode.value || isPaused.value || letsGoModal.value) return
    const audioElement = myMusic.value
    if (!audioElement) return

    if (audioElement.ended) {
        advanceSharedLiveStation({ force: true })
        return
    }

    const trackLength = audioElement.duration
    if (!Number.isFinite(trackLength) || trackLength <= 0) return
    if (trackLength - (audioElement.currentTime || 0) <= 0.2) {
        advanceSharedLiveStation({ force: true })
    }
}

const updateRange = () => {
    if (originAudio.value) return

    if (!isSeeking.value && myMusic.value) {
        currentTime.value = myMusic.value.currentTime;
        updatePlaybackPosition();
    }
    updateVolume();
    maybeAdvanceLiveIfFinished()
};

const updateRangeSupport = () => {
    if (!originAudio.value) return

    if (!isSeeking.value && myMusicSupport.value) {
        currentTime.value = myMusicSupport.value.currentTime;
        updatePlaybackPosition();
    }
    updateVolume();
};

const seekAudio = () => {
    const activeElement = getActiveAudio()
    if (activeElement) {
        // Only seek the active track. Syncing both can push the inactive
        // (often shorter) track to its end and fire `ended` → next track.
        // Skip a no-op 0→0 assign: some browsers treat it as a seek and drop the buffer.
        const nextTime = Number(currentTime.value) || 0
        if (Math.abs((activeElement.currentTime || 0) - nextTime) > 0.05) {
            activeElement.currentTime = nextTime
        }
    }
    updateVolume();
};

const updateVolume = () => {
    const uiVolume = volume.value / 100;
    // Fade the ACTIVE element only, whichever side it is on. The old code
    // returned 1 whenever originAudio was true, so tracks playing on the
    // support element never faded at all — the fade only worked every
    // other song. The inactive element always stays at full UI volume, so
    // it starts loud the moment it becomes active. No fade in live mode:
    // the station is a stream and advances on its own.
    const activeElement = getActiveAudio()
    if (myMusic.value) {
        const isActive = myMusic.value === activeElement
        myMusic.value.volume = uiVolume * (isActive && !isLiveMode.value ? getEndFadeMultiplier(myMusic.value) : 1)
    }
    if (myMusicSupport.value) {
        const isActive = myMusicSupport.value === activeElement
        myMusicSupport.value.volume = uiVolume * (isActive && !isLiveMode.value ? getEndFadeMultiplier(myMusicSupport.value) : 1)
    }
};

const matchVoiceControlWidth = () => {
    if (boxWrapper.value && voiceControlItem.value) {
        const boxWidth = boxWrapper.value.offsetWidth - 80;
        voiceControlItem.value.style.width = boxWidth + 'px';
    }
};

const goToStart = () => {
    currentTime.value = 0
    const activeElement = getActiveAudio()
    if (activeElement && Math.abs(activeElement.currentTime || 0) > 0.05) {
        activeElement.currentTime = 0
    }
    syncDurationFromActive()
    updateVolume()
}

const trackHasGenre = (track, genreKeyword) => {
    if (!track?.genre || !genreKeyword) return false
    const genre = String(track.genre).toLowerCase()
    const words = String(genreKeyword).toLowerCase().split(/\s+/).filter(Boolean)
    return words.every((word) => genre.includes(word))
}

// When a genre is turned off, the idle (upcoming) buffer may still hold a matching track.
// Refresh that buffer so the deactivated genre is not played next. Never touch the playing buffer.
const refreshQueuedTrackIfMatchesGenre = async (genreKeyword) => {
    if (activePlaybackPlaylist.value || isLiveMode.value) return

    const upcomingIsSupport = !originAudio.value
    const upcomingTrack = upcomingIsSupport ? currentSupportTrack.value : currentOriginTrack.value
    if (!trackHasGenre(upcomingTrack, genreKeyword)) return

    if (upcomingIsSupport) {
        await getRandomNumberSupport()
        myMusicSupport.value?.load()
    } else {
        await getRandomNumber()
        myMusic.value?.load()
    }
}

const activeGenre = async (item, parent = null) => {
    const hadChildren = Array.isArray(item.children) && item.children.length
    const wasOn = !!item.active

    if (hadChildren) {
        // Only a direct parent click turns the whole genre group on or off.
        const next = !item.active
        item.children.forEach((child) => {
            child.active = next
        })
        item.active = next
    } else {
        item.active = !item.active
        // Selecting a child activates its parent, but turning children off never
        // deactivates the parent; only clicking the parent itself can do that.
        if (item.active && parent) parent.active = true
    }

    openGenres.value = false
    openGenres.value = true
    localStorage.removeItem('myGenres')
    localStorage.setItem('myGenres', JSON.stringify(genres.value))

    const name = item.text || item.genre
    const turnedOff = wasOn && !item.active
    const broadGenreFallback = !hadChildren
        && turnedOff
        && parent?.active
        && !parent.children.some((child) => child.active)

    if (broadGenreFallback) {
        const parentName = parent.text || parent.genre
        toast.info(`You'll hear all ${parentName} tracks.`, { title: 'Genre', highlight: parentName })
    } else if (turnedOff) {
        toast.info(`You won't hear ${name} in upcoming tracks.`, { title: 'Genre', highlight: name })
        const keyword = hadChildren
            ? item.genre
            : (parent?.genre ? `${parent.genre} ${item.genre}` : item.genre)
        await refreshQueuedTrackIfMatchesGenre(keyword)
    } else {
        toast.info(`You'll also hear ${name}.`, { title: 'Genre', highlight: name })
    }
}

const openGenres = ref(false)
const expandedGenre = ref(null)
const openPlaylists = ref(false)
const userPlaylists = ref([])
const trackPlaylistIds = ref([])
const playlistActionBusy = ref(false)

// Inline "create playlist" from the player hover menu
const showCreatePlaylistModal = ref(false)
const newPlaylistName = ref('')
const creatingPlaylist = ref(false)
const createPlaylistError = ref('')
const playlistNameInput = ref(null)

const currentPlayingTrack = computed(() => (
    originAudio.value ? currentSupportTrack.value : currentOriginTrack.value
))

const isHostVoicePlaying = computed(() => isHostVoiceTrack(currentPlayingTrack.value))

const isInAnyPlaylist = computed(() => trackPlaylistIds.value.length > 0)

const playlistMenuItems = computed(() => (
    (userPlaylists.value || []).map((playlist) => ({
        ...playlist,
        active: trackPlaylistIds.value.includes(playlist.id),
        isPlayingSource: activePlaybackPlaylist.value?.id === playlist.id,
    }))
))

const loadUserPlaylists = async () => {
    if (!isLoggedIn.value) {
        userPlaylists.value = []
        trackPlaylistIds.value = []
        return
    }

    const { data } = await getUserPlaylists()
    userPlaylists.value = data || []
}

const refreshTrackPlaylistIds = async () => {
    const musicId = currentPlayingTrack.value?.id
    if (!isLoggedIn.value || !musicId) {
        trackPlaylistIds.value = []
        return
    }

    const { data } = await getTrackPlaylistIds(musicId)
    trackPlaylistIds.value = data || []
}

let playlistMenuRefreshPromise = null
const refreshPlaylistMenu = () => {
    if (!isLoggedIn.value) return Promise.resolve()
    if (!playlistMenuRefreshPromise) {
        playlistMenuRefreshPromise = (async () => {
            await loadUserPlaylists()
            await refreshTrackPlaylistIds()
        })().finally(() => { playlistMenuRefreshPromise = null })
    }
    return playlistMenuRefreshPromise
}

const togglePlaylistMenu = () => {
    openPlaylists.value = !openPlaylists.value
    if (openPlaylists.value) refreshPlaylistMenu()
}

const isMobileViewport = () => typeof window !== 'undefined' && window.innerWidth <= 768

const toggleGenresMenu = () => {
    openGenres.value = !openGenres.value
    if (!openGenres.value) expandedGenre.value = null
}

const closeGenresMenu = () => {
    openGenres.value = false
    expandedGenre.value = null
}

const toggleGenreChildren = (genre) => {
    if (!genre?.children?.length) return
    expandedGenre.value = expandedGenre.value === genre.genre ? null : genre.genre
}

const hoverGenreChildren = (event, genre) => {
    if (event.pointerType !== 'mouse' || !genre?.children?.length) return
    expandedGenre.value = genre.genre
}

const leaveGenreChildren = (event, genre) => {
    if (event.pointerType !== 'mouse') return
    if (expandedGenre.value === genre?.genre) expandedGenre.value = null
}

const openPlaylistMenuDesktop = () => {
    if (!openPlaylists.value) refreshPlaylistMenu()
    openPlaylists.value = true
    notShowing.value = false
}

const closePlaylistMenuDesktop = () => {
    openPlaylists.value = false
    // If the pointer left the player entirely through the menu, hide controls again.
    requestAnimationFrame(() => {
        if (!openPlaylists.value && playerBox.value && !playerBox.value.matches(':hover')) {
            notShowing.value = true
        }
    })
}

const onPlayerBoxEnter = () => {
    // Mobile uses tap-outside toggle instead of hover.
    if (isMobileViewport()) return
    notShowing.value = false
}

const onPlayerBoxLeave = () => {
    if (isMobileViewport()) return
    // Keep controls visible while the playlist menu is open so the mouse can
    // travel from the icon onto the dropdown without collapsing everything.
    if (openPlaylists.value) return
    notShowing.value = true
}

const goToPlaylistsPage = () => {
    openPlaylists.value = false
    router.push('/playlists')
}

const goToLogin = () => {
    openPlaylists.value = false
    router.push('/login')
}

/* --- Inline create playlist from player menu --- */
const openCreatePlaylistModal = () => {
  openPlaylists.value = false
  createPlaylistError.value = ''
  newPlaylistName.value = ''
  showCreatePlaylistModal.value = true
  nextTick().then(() => playlistNameInput.value?.focus())
}

const closeCreatePlaylistModal = () => {
  if (creatingPlaylist.value) return
  showCreatePlaylistModal.value = false
  createPlaylistError.value = ''
  newPlaylistName.value = ''
}

const handleCreatePlaylist = async () => {
  createPlaylistError.value = ''
  creatingPlaylist.value = true

  const { data, error: createErr } = await createPlaylist({
    name: newPlaylistName.value,
  })

  creatingPlaylist.value = false

  if (createErr) {
    createPlaylistError.value = createErr
    return
  }

  // Add to local list so it shows up immediately in the menu
  userPlaylists.value = [data, ...(userPlaylists.value || [])]
  showCreatePlaylistModal.value = false
  newPlaylistName.value = ''
}

// Mobile: tap anywhere on the page to slide next/genre (and header menu) into
// frame. They only slide back out when the tap is outside the player chrome.
// Genre/playlist dropdowns close on any tap except the menu itself.
const onMobilePageClick = (event) => {
    if (!isMobileViewport()) return
    if (letsGoModal.value) return
    if (!isPlayerRoutePath(route.path)) return

    const target = event.target
    if (!(target instanceof Element)) return
    if (target.closest('.WelcomeModal, .NotificationStack, .AndroidAppPromo')) return

    const inGenreMenu = !!target.closest('.genre-button-box.isMobile')
    const inPlaylistMenu = !!target.closest('.playlist-control')
    const inPlayerChrome = !!(
        playerBox.value?.contains(target) ||
        target.closest('.next-button-box') ||
        target.closest('.playing-status') ||
        target.closest('.genre-button-box') ||
        target.closest('.user-menu')
    )

    if (openGenres.value && !inGenreMenu) {
        closeGenresMenu()
    }
    if (openPlaylists.value && !inPlaylistMenu) {
        openPlaylists.value = false
    }

    if (inPlayerChrome) {
        notShowing.value = false
        return
    }

    notShowing.value = !notShowing.value
}

const onPlaylistClick = async (playlist) => {
    const musicId = currentPlayingTrack.value?.id
    if (!musicId || !playlist?.id || playlistActionBusy.value) return

    const playlistName = playlist.name || 'Untitled'
    const trackTitle = currentPlayingTrack.value?.title || 'Track'
    const alreadyInPlaylist = trackPlaylistIds.value.includes(playlist.id)

    playlistActionBusy.value = true

    if (alreadyInPlaylist) {
        const { error } = await removeTrackFromPlaylist(playlist.id, musicId)
        playlistActionBusy.value = false

        if (error) {
            console.error('Failed to remove track from playlist:', error)
            toast.error(error.message || 'Could not remove this track from the playlist.', {
                title: 'Playlist',
            })
            return
        }

        trackPlaylistIds.value = trackPlaylistIds.value.filter((id) => id !== playlist.id)
        toast.success(`“${trackTitle}” removed from “${playlistName}”.`, {
            title: 'Removed from playlist',
        })
        openPlaylists.value = false
        openPlaylists.value = true
        return
    }

    const { error } = await addTrackToPlaylist(playlist.id, musicId)
    playlistActionBusy.value = false

    if (error) {
        console.error('Failed to add track to playlist:', error)
        toast.error(error.message || 'Could not add this track to the playlist.', {
            title: 'Playlist',
        })
        return
    }

    trackPlaylistIds.value = [...trackPlaylistIds.value, playlist.id]
    toast.success(`“${trackTitle}” added to “${playlistName}”.`, {
        title: 'Added to playlist',
    })
    openPlaylists.value = false
    openPlaylists.value = true
}

const returnToMainRandom = async ({ silent = false } = {}) => {
    activePlaybackPlaylist.value = null
    activePlaylistTracks.value = []

    pauseAudio()
    letsGoModal.value = false
    isPaused.value = false
    hasStartedPlaybackOnce.value = false
    originAudio.value = false
    isLoading.value = true

    currentOriginTrack.value = null
    currentSupportTrack.value = null
    storeSimple.value.currentOriginTrack = null
    storeSimple.value.currentSupportTrack = null

    const [origin, support] = await Promise.all([getRandomNumber(), getRandomNumberSupport()])
    if (origin && support && origin.id === support.id) {
        await getRandomNumberSupport()
    }

    goToStart()
    await playAudio()

    if (!silent) {
        toast.success('Back to main radio shuffle.', { title: 'Radio' })
    }
}

const playFromPlaylist = async (playlist) => {
    if (!playlist?.id || playlistPlayBusy.value) return

    if (isLiveMode.value) {
        isLiveMode.value = false
        actualMode.value = 'random'
        desiredMode.value = 'random'
        stopLiveSync()
    }

    // Clicking the active playlist's play button exits playlist mode
    // and resumes the main random radio list.
    if (activePlaybackPlaylist.value?.id === playlist.id) {
        playlistPlayBusy.value = true
        openPlaylists.value = false
        try {
            await returnToMainRandom()
        } catch (err) {
            console.error('returnToMainRandom failed:', err)
            toast.error(err.message || 'Could not return to radio.', { title: 'Radio' })
            isLoading.value = false
        } finally {
            playlistPlayBusy.value = false
        }
        return
    }

    playlistPlayBusy.value = true
    openPlaylists.value = false

    try {
        const { data, error } = await getPlaylistTracks(playlist.id)

        if (error) {
            toast.error(error || 'Could not load this playlist.', { title: 'Playlist' })
            return
        }

        const playableTracks = (data || []).filter((track) => track?.audio)
        if (!playableTracks.length) {
            toast.error(`“${playlist.name || 'Untitled'}” has no playable tracks yet.`, {
                title: 'Empty playlist',
            })
            return
        }

        activePlaybackPlaylist.value = {
            id: playlist.id,
            name: playlist.name || 'Untitled',
        }
        activePlaylistTracks.value = playableTracks

        pauseAudio()
        letsGoModal.value = false
        isPaused.value = false
        hasStartedPlaybackOnce.value = false
        originAudio.value = false
        isLoading.value = true

        const first = playableTracks[Math.floor(Math.random() * playableTracks.length)]
        const second = playableTracks.find((track) => track.id !== first.id) || first

        currentOriginTrack.value = first
        currentSupportTrack.value = second
        storeSimple.value.currentOriginTrack = first
        storeSimple.value.currentSupportTrack = second
        setAudioSource(myMusic.value, first)
        setAudioSource(myMusicSupport.value, second)

        goToStart()
        await playAudio()

        toast.success(`Now playing from “${playlist.name || 'Untitled'}”.`, {
            title: 'Playlist',
        })
    } catch (err) {
        console.error('playFromPlaylist failed:', err)
        toast.error(err.message || 'Could not play this playlist.', { title: 'Playlist' })
        isLoading.value = false
    } finally {
        playlistPlayBusy.value = false
    }
}

watch(isLoggedIn, async (loggedIn) => {
    if (loggedIn) {
        await loadUserPlaylists()
        await refreshTrackPlaylistIds()
    } else {
        userPlaylists.value = []
        trackPlaylistIds.value = []
        openPlaylists.value = false
        activePlaybackPlaylist.value = null
        activePlaylistTracks.value = []
    }
})

watch(() => route.path, (path, prevPath) => {
    if (prevPath === '/playlists' && path !== '/playlists') refreshPlaylistMenu()
})

watch(
    () => [currentPlayingTrack.value?.id, isLoggedIn.value],
    async () => {
        await refreshTrackPlaylistIds()
    }
)

const handleKeyPlays = (event) => {
    if (letsGoModal.value) return

    // Player stays mounted (hidden) on auth pages — don't steal typing keys.
    if (!isPlayerRoutePath(route.path)) return

    const tag = event.target?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target?.isContentEditable) return

    if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault()
        playMusic()
    }
    else if (event.code === 'ArrowRight') {
        if (!isLiveMode.value) playNextMusic()
    }
};


const checkGenreAndSetupVideo = async () => {
    const currentMusic = originAudio.value ? currentSupportTrack.value : currentOriginTrack.value
    const currentGenre = currentMusic?.genre || ''

    if (currentMusic && (currentGenre.includes('electronic') || currentGenre.includes('relax'))) {
        shouldShowVideo.value = true
        await setupVideo()
    } else {
        shouldShowVideo.value = false
        if (videoElement.value) {
            videoElement.value.pause()
            videoElement.value.currentTime = 0
        }
    }
}

const setupVideo = async () => {
    if (videoElement.value && shouldShowVideo.value) {
        // Ensure video is muted for autoplay to work
        videoElement.value.muted = true
        videoElement.value.volume = 0

        // Remove controls if they were set by default
        videoElement.value.controls = false

        // Set to loop if desired
        videoElement.value.loop = true

        // For mobile Safari - prevents fullscreen playback
        videoElement.value.playsinline = true

        // Some browsers require explicit loading
        if (!videoLoaded.value) {
            await videoElement.value.load()
            videoLoaded.value = true
        }

        // Attempt to play
        const playPromise = videoElement.value.play()

        if (playPromise !== undefined) {
            playPromise.catch(error => {
                console.error('Autoplay prevented:', error)

            })
        }
    }
}


// Start the API call IMMEDIATELY on the client during component creation (the `created` hook phase).
// This fires the Supabase fetch as soon as the JS file is evaluated in the browser, without
// waiting for compiling the template, mounting DOM, or rendering any sub-components.
// It runs in the background and is COMPLETELY non-blocking, so the WelcomeModal and background
// stars render instantly (under 10ms) without any white screen or blank delays.
let genresReady = false
const initializeTracks = async () => {
    let lastGenres = null
    if (import.meta.client) {
        lastGenres = localStorage.getItem('myGenres')
    }

    if (!!lastGenres) {
        genres.value = ensureGenreChildren(JSON.parse(lastGenres))
    } else {
        genres.value = ensureGenreChildren(storeSimple.value.genres)
    }
    genresReady = true

    // Origin/support tracks are picked directly in the database via the get_random_track
    // RPC function, so no music list needs to be downloaded here anymore.
    const dedicatedTrackId = getDedicatedTrackId()
    if (dedicatedTrackId) {
        const { data: dedicatedTrack } = await getMusicById(dedicatedTrackId)
        if (dedicatedTrack?.audio) {
            currentOriginTrack.value = dedicatedTrack
            storeSimple.value.currentOriginTrack = dedicatedTrack
            // Opening a dedicated track link turns repeat on for that track
            // (never for a host voice).
            isRepeat.value = !isHostVoiceTrack(dedicatedTrack)
            await getRandomNumberSupport()
        } else {
            toast.error('This track link is not available.', { title: 'Track' })
            router.replace('/')
            const [origin, support] = await Promise.all([getRandomNumber(), getRandomNumberSupport()])
            if (origin && support && origin.id === support.id) {
                await getRandomNumberSupport()
            }
        }
    } else if (getCustomTrackFromRoute()) {
        const customTrack = getCustomTrackFromRoute()
        currentOriginTrack.value = customTrack
        storeSimple.value.currentOriginTrack = customTrack

        // Still pick a random support track so radio transitions seamlessly afterward
        await getRandomNumberSupport()
    } else if (wantLive.value) {
        const row = await ensureLiveStation()
        const liveTrack = liveRowToTrack(row)
        if (liveTrack) {
            currentOriginTrack.value = liveTrack
            storeSimple.value.currentOriginTrack = liveTrack
        } else {
            await getRandomNumber()
        }
    } else {
        // Fire both DB requests in parallel instead of one-after-the-other — halves the
        // network round-trip time before the very first track is ready to play. Both
        // exclude-checks are no-ops on this first call anyway (both refs start out null),
        // so behavior is unchanged except for the rare case where the two random picks
        // land on the same track, which we detect and correct right after.
        const [origin, support] = await Promise.all([getRandomNumber(), getRandomNumberSupport()])
        if (origin && support && origin.id === support.id) {
            await getRandomNumberSupport()
        }
    }
}

let tracksInitPromise = null
if (import.meta.client) {
    tracksInitPromise = initializeTracks()
}

// SPA navigation into /track/[id] (e.g. clicking the playing title): the
// player stays mounted, so load that track here and switch repeat on.
// Leaving the dedicated link back to the normal player drops forced repeat.
watch(
    () => route.params.id,
    async (rawId, prevRawId) => {
        if (!import.meta.client || rawId === prevRawId) return
        const dedicatedTrackId = getDedicatedTrackId()
        if (!dedicatedTrackId) {
            if (prevRawId) isRepeat.value = false
            return
        }
        await (tracksInitPromise || Promise.resolve())
        if (getDedicatedTrackId() !== dedicatedTrackId) return

        const currentTrack = originAudio.value ? currentSupportTrack.value : currentOriginTrack.value
        if (currentTrack?.id === dedicatedTrackId && !isLiveMode.value) {
            // Already playing this track — keep it seamless, just repeat it
            // (never a host voice).
            isRepeat.value = !isHostVoiceTrack(currentTrack)
            return
        }

        const { data: dedicatedTrack } = await getMusicById(dedicatedTrackId)
        if (getDedicatedTrackId() !== dedicatedTrackId) return
        if (!dedicatedTrack?.audio) {
            toast.error('This track link is not available.', { title: 'Track' })
            router.replace('/')
            return
        }

        const wasPlaying = storeSimple.value.isPlaying
        if (isLiveMode.value) {
            isLiveMode.value = false
            actualMode.value = 'random'
            desiredMode.value = 'random'
            stopLiveSync()
        }
        activePlaybackPlaylist.value = null
        activePlaylistTracks.value = []
        bumpPlayAttempt()
        try {
            myMusic.value?.pause()
            myMusicSupport.value?.pause()
        } catch {
            // ignore
        }
        originAudio.value = false
        isPaused.value = false
        currentTime.value = 0
        currentOriginTrack.value = dedicatedTrack
        storeSimple.value.currentOriginTrack = dedicatedTrack
        setAudioSource(myMusic.value, dedicatedTrack)
        coverMusic.value = dedicatedTrack.cover || ''
        duration.value = 0
        isRepeat.value = !isHostVoiceTrack(dedicatedTrack)
        if (wasPlaying && !letsGoModal.value) {
            isLoading.value = true
            armLoadingSkipTimer()
            await playAudio()
        }
    },
)

const initMediaSession = () => {
    if (typeof window === 'undefined' || !('mediaSession' in navigator)) return;

    navigator.mediaSession.setActionHandler('play', async () => {
        if (isPaused.value) {
            await resumeAudio();
        } else {
            await playAudio();
        }
    });

    navigator.mediaSession.setActionHandler('pause', () => {
        pauseAudio();
    });

    navigator.mediaSession.setActionHandler('previoustrack', async () => {
        if (isLiveMode.value) return
        await playNextMusic();
    });

    navigator.mediaSession.setActionHandler('nexttrack', async () => {
        if (isLiveMode.value) return
        await playNextMusic();
    });

    if ('setActionHandler' in navigator.mediaSession) {
        try {
            navigator.mediaSession.setActionHandler('seekto', (details) => {
                if (isLiveMode.value) return
                const activeElement = originAudio.value ? myMusicSupport.value : myMusic.value;
                if (activeElement && details.seekTime !== undefined) {
                    activeElement.currentTime = details.seekTime;
                    currentTime.value = details.seekTime;
                    updatePlaybackPosition();
                }
            });
        } catch (error) {
            console.warn('seekto action handler not supported', error);
        }

        try {
            navigator.mediaSession.setActionHandler('seekbackward', (details) => {
                if (isLiveMode.value) return
                const activeElement = originAudio.value ? myMusicSupport.value : myMusic.value;
                if (activeElement) {
                    const offset = details.seekOffset || 10;
                    activeElement.currentTime = Math.max(activeElement.currentTime - offset, 0);
                    currentTime.value = activeElement.currentTime;
                    updatePlaybackPosition();
                }
            });
        } catch (error) {
            console.warn('seekbackward action handler not supported', error);
        }

        try {
            navigator.mediaSession.setActionHandler('seekforward', (details) => {
                if (isLiveMode.value) return
                const activeElement = originAudio.value ? myMusicSupport.value : myMusic.value;
                if (activeElement) {
                    const offset = details.seekOffset || 10;
                    activeElement.currentTime = Math.min(activeElement.currentTime + offset, activeElement.duration || 0);
                    currentTime.value = activeElement.currentTime;
                    updatePlaybackPosition();
                }
            });
        } catch (error) {
            console.warn('seekforward action handler not supported', error);
        }
    }
};

onMounted(async () => {
    window.addEventListener('click', onMobilePageClick, true);

    try {
        if (import.meta.client && sessionStorage.getItem('skipLetsGo') === '1') {
            sessionStorage.removeItem('skipLetsGo')
            autoPlayAfterLogin.value = true
            letsGoModal.value = false
            // WelcomeModal will not mount — clear black boot immediately.
            releaseIntroCover()
        }

        // Safety: never leave the pure-black boot cover stuck if WelcomeModal fails.
        if (import.meta.client && letsGoModal.value) {
            setTimeout(() => releaseIntroCover(), 6000)
        }

        // Await the fetch that was already kicked off in the creation (created/setup) phase.
        await (tracksInitPromise || (tracksInitPromise = initializeTracks()))

        if (!genresReady) {
            genres.value = ensureGenreChildren(storeSimple.value.genres)
        }

        // Bind ready listeners BEFORE setting src so a cached/fast load cannot be missed.
        const markOriginAudioReady = () => {
            if (isAudioReady.value) return
            isAudioReady.value = true
            // Player spinner stays hidden: intro LOADING covered it; Let's GO means play is instant.
            isLoading.value = false
        }

        myMusic.value.addEventListener('loadedmetadata', () => {
            if (!originAudio.value) syncDurationFromActive()
        });

        myMusicSupport.value.addEventListener('loadedmetadata', () => {
            if (originAudio.value) syncDurationFromActive()
        });

        // canplay is too early (a few frames). Let's GO only after canplaythrough / enough buffer.
        myMusic.value.addEventListener('canplaythrough', markOriginAudioReady)

        if (myMusic.value) myMusic.value.preload = 'auto'
        if (myMusicSupport.value) myMusicSupport.value.preload = 'auto'

        // Both <audio> tags start every track with crossOrigin="anonymous", but the file
        // host does not send CORS headers, so a cross-origin media load fails. The playing
        // element recovers via the retry inside waitForAudioReady, but the idle (preloading)
        // buffer has nobody awaiting it — its `error` fired unobserved and the queued track
        // stayed unloaded forever. Pressing "next" then stalled on the dead buffer and
        // eventually replayed the previous track. Retry without CORS right here so the
        // queued track is genuinely ready when it becomes the active one.
        const bindCorsRecovery = (audioElement) => {
            audioElement?.addEventListener('error', () => {
                retryAudioWithoutCors(audioElement)
            })
        }

        bindCorsRecovery(myMusic.value)
        bindCorsRecovery(myMusicSupport.value)

        // The DB fetch above may have resolved before the <audio> elements existed (their
        // refs are only populated once mounting completes), so setAudioSource inside
        // getRandomNumber/getRandomNumberSupport would have been a no-op back then. Apply
        // the sources now that the refs are guaranteed to exist.
        setAudioSource(myMusic.value, currentOriginTrack.value)
        setAudioSource(myMusicSupport.value, currentSupportTrack.value)

        // Keep WelcomeModal on LOADING until the player audio is buffered enough
        // that Let's GO can start playback in the same click, with no extra wait.
        // BUT the first track gets the same 10s load limit as every later track:
        // if it errors or is still not playable after 10s, move on to the next
        // track instead of leaving the global LOADING up forever (the old code
        // waited 25s once and, on failure, never marked ready — only a manual
        // refresh could recover). After MAX_CONSECUTIVE_AUTO_SKIPS failed
        // attempts, stop waiting and enable Let's GO anyway: pressing it runs
        // the normal play path with its own 10s skip recovery, so the player
        // is usable and the loading overlay is never stuck.
        // A dedicated /track/[id], custom-link or live track is never swapped
        // out here; on failure we just enable Let's GO for that same track.
        const canSwapIntroTrack = !getDedicatedTrackId() && !getCustomTrackFromRoute() && !wantLive.value && !isLiveMode.value
        let introLoadAttempts = 0
        while (letsGoModal.value && !isAudioReady.value) {
            const introTrack = currentOriginTrack.value
            if (!introTrack?.audio || !myMusic.value) {
                // No track could be selected at all — don't trap the user on
                // LOADING; Let's GO will retry selection and report if empty.
                isLoading.value = false
                isAudioReady.value = true
                break
            }
            if (isBufferedEnoughToPlayInstantly(myMusic.value)) {
                markOriginAudioReady()
                break
            }
            try {
                await waitUntilIntroAudioPlayable(myMusic.value, LOADING_SKIP_TIMEOUT_MS)
                markOriginAudioReady()
                break
            } catch (error) {
                if (isAudioReady.value || !letsGoModal.value) break
                if (isBufferedEnoughToPlayInstantly(myMusic.value) || (myMusic.value.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA && getBufferedAhead(myMusic.value) >= 2)) {
                    markOriginAudioReady()
                    break
                }
                introLoadAttempts += 1
                console.warn(`Intro track failed to load within ${LOADING_SKIP_TIMEOUT_MS / 1000}s (attempt ${introLoadAttempts}):`, error)
                if (!canSwapIntroTrack || introLoadAttempts > MAX_CONSECUTIVE_AUTO_SKIPS) {
                    isLoading.value = false
                    isAudioReady.value = true
                    if (canSwapIntroTrack) {
                        toast.error('Tracks are taking too long to load. Check your connection and press play again.', { title: 'Player' })
                    }
                    break
                }
                // Advance to the next track: prefer the already-queued support
                // track, otherwise fetch a fresh random one (time-boxed so a
                // hung request cannot stall the intro either).
                const queuedTrack = currentSupportTrack.value?.audio && currentSupportTrack.value.id !== introTrack.id
                    ? currentSupportTrack.value
                    : null
                if (queuedTrack) {
                    currentOriginTrack.value = queuedTrack
                    storeSimple.value.currentOriginTrack = queuedTrack
                    currentSupportTrack.value = null
                    storeSimple.value.currentSupportTrack = null
                    duration.value = 0
                    setAudioSource(myMusic.value, queuedTrack)
                    // Queue a replacement support track in the background.
                    getRandomNumberSupport().catch(() => {})
                } else {
                    const fetchedTrack = await Promise.race([
                        getRandomNumber().catch(() => null),
                        new Promise((resolve) => setTimeout(() => resolve(null), LOADING_SKIP_TIMEOUT_MS)),
                    ])
                    if (!fetchedTrack?.audio || fetchedTrack.id === introTrack.id) {
                        isLoading.value = false
                        isAudioReady.value = true
                        break
                    }
                    duration.value = 0
                    setAudioSource(myMusic.value, fetchedTrack)
                }
            }
        }

        // Dynamic Loading state bound directly to native HTML5 Audio events of the active track
        const bindAudioLoadingEvents = (audioElement, isSupport) => {
            const isActive = () => {
                return originAudio.value === isSupport;
            };

            audioElement.addEventListener('loadstart', () => {
                if (isActive()) isLoading.value = true;
            });
            audioElement.addEventListener('waiting', () => {
                if (isActive()) isLoading.value = true;
            });
            audioElement.addEventListener('stalled', () => {
                if (isActive()) isLoading.value = true;
            });
            audioElement.addEventListener('seeking', () => {
                if (isActive()) isLoading.value = true;
            });
            audioElement.addEventListener('playing', () => {
                if (isActive()) isLoading.value = false;
            });
            audioElement.addEventListener('play', () => {
                // Only trigger visual loading spinner on play IF the audio doesn't have enough buffered data yet.
                // Checking readyState < 3 (HAVE_FUTURE_DATA) prevents the annoying loading spinner flash on instant playback.
                if (isActive() && audioElement.readyState < 3) {
                    isLoading.value = true;
                }
            });
        };

        bindAudioLoadingEvents(myMusic.value, false);
        bindAudioLoadingEvents(myMusicSupport.value, true);

        initMediaSession();

        setTimeout(() => {
            updateMediaSession('paused');
            updateMediaMetadata();
        }, 200);

        window.addEventListener('keydown', handleKeyPlays);

        updateVolume();

        setTimeout(matchVoiceControlWidth, 100);

        await loadUserPlaylists()
        await refreshTrackPlaylistIds()
        window.addEventListener('resize', matchVoiceControlWidth);
    } finally {
        playerInitResolve?.()

        if (autoPlayAfterLogin.value) {
            try {
                await playMusic()
            } catch (error) {
                console.warn('Autoplay after login failed:', error)
            }
        }
    }
});

onBeforeUnmount(() => {
    stopLiveSync()
    clearLoadingSkipTimer()
    window.removeEventListener('keydown', handleKeyPlays);
    window.removeEventListener('click', onMobilePageClick, true);
    window.removeEventListener('resize', matchVoiceControlWidth);

    if (typeof window !== 'undefined' && 'mediaSession' in navigator) {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('previoustrack', null);
        navigator.mediaSession.setActionHandler('nexttrack', null);
        if ('seekto' in navigator.mediaSession) {
            navigator.mediaSession.setActionHandler('seekto', null);
        }
        if ('seekbackward' in navigator.mediaSession) {
            navigator.mediaSession.setActionHandler('seekbackward', null);
        }
        if ('seekforward' in navigator.mediaSession) {
            navigator.mediaSession.setActionHandler('seekforward', null);
        }
    }
});

watch(isLoading, (loading) => {
    if (loading) armLoadingSkipTimer()
    else clearLoadingSkipTimer()
})

watch(letsGoModal, (isIntro) => {
    if (isIntro) {
        clearLoadingSkipTimer()
        return
    }
    if (isLoading.value) armLoadingSkipTimer()
})

watch(
    desiredMode,
    async (mode) => {
        if (letsGoModal.value) return
        if (mode === 'live' && isLiveMode.value) return
        if (mode === 'random' && !isLiveMode.value) return

        liveBusy.value = true
        modeBusy.value = true
        try {
            if (mode === 'live') await enterLiveMode()
            else await exitLiveMode()
        } catch (error) {
            console.error('Playback mode switch failed:', error)
            toast.error('Could not switch radio mode.', { title: 'Radio' })
            desiredMode.value = isLiveMode.value ? 'live' : 'random'
        } finally {
            liveBusy.value = false
            modeBusy.value = false
        }
    },
)

const currentMusicIndex = ref(-1)

watch(() => coverMusic.value, (newCover, oldCover) => {
    if (newCover !== oldCover) {
        isCoverLoaded.value = false
    }
})

</script>


<template>
    <div class="PlayerMain">

        <div
            class="main-container"
            :class="{ 'mobile-chrome-visible': !notShowing }"
        >
            <div v-show="shouldShowVideo && videoLoaded" class="video-wrap">
                <video ref="videoElement" autoplay playsinline loop class="">
                    <source
                        src="https://static.vecteezy.com/system/resources/previews/003/769/185/mp4/interstellar-space-travel-universe-to-the-m31-spiral-galaxy-free-video.mp4"
                        type="video/mp4">
                </video>
            </div>
            <div class="back-img"
                :style="`background-image: url(${!!coverMusic ? coverMusic : '/images/background-dance-1.jpg'})`">
            </div>
            <Stars class="bg-stars" />
            <LedLights
                :playing="storeSimple.isPlaying"
                :generation="visualizerGeneration"
                :active-audio="originAudio ? myMusicSupport : myMusic"
            />

            <!-- <div class="back-dark" :class="{ 'no-image': !currentOriginTrack?.cover }"></div> -->

            <div
                ref="playerBox"
                class="player-box"
                @click.stop
                @mouseover="onPlayerBoxEnter"
                @mouseleave="onPlayerBoxLeave"
            >
                <div v-show="!isHostVoicePlaying" @click.stop="toggleRepeat" class="cursor-pointer control-item" :class="{ 'show': !notShowing || openPlaylists }">
                    <div class="repeat-icon" :class="{ 'active': isRepeat }">
                        <IconsRepeat />
                    </div>
                </div>

                <div
                    v-show="!isHostVoicePlaying"
                    class="cursor-pointer control-item playlist-control"
                    :class="{ 'show': !notShowing || openPlaylists, 'menu-open': openPlaylists }"
                    @click.stop
                >
                    <div class="isMobile" @click.stop="togglePlaylistMenu">
                        <div class="repeat-icon" :class="{ 'active': isInAnyPlaylist }">
                            <IconsPlaylist />
                        </div>
                        <div class="playlist-menu-wrap" :class="{ 'is-open': openPlaylists }">
                            <div class="genre-list playlist-list" :class="{ 'close-genres': !openPlaylists }" @click.stop>
                                <div v-if="!isLoggedIn" class="playlist-empty">
                                    <div class="py-2 genre-element playlist-empty-title">Login required</div>
                                    <div class="playlist-empty-text">
                                        Sign in to create playlists and save tracks.
                                    </div>
                                    <button type="button" class="playlist-empty-link" @click.stop="goToLogin">
                                        <span>Login</span>
                                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
                                            <path fill-rule="evenodd" d="M8.636 3.5a.5.5 0 0 0-.5-.5H1.5A1.5 1.5 0 0 0 0 4.5v10A1.5 1.5 0 0 0 1.5 16h10a1.5 1.5 0 0 0 1.5-1.5V7.864a.5.5 0 0 0-1 0V14.5a.5.5 0 0 1-.5.5h-10a.5.5 0 0 1-.5-.5v-10a.5.5 0 0 1 .5-.5h6.636a.5.5 0 0 0 .5-.5" />
                                            <path fill-rule="evenodd" d="M16 .5a.5.5 0 0 0-.5-.5h-5a.5.5 0 0 0 0 1h3.793L6.146 9.146a.5.5 0 1 0 .708.708L15 1.707V5.5a.5.5 0 0 0 1 0z" />
                                        </svg>
                                    </button>
                                </div>
                                <div v-else-if="!playlistMenuItems.length" class="playlist-empty">
                                    <div class="py-2 genre-element playlist-empty-title">No playlists</div>
                                    <div class="playlist-empty-text">
                                        Create a playlist first, then you can add this track.
                                    </div>
                                    <button type="button" class="playlist-create-btn" @click.stop="openCreatePlaylistModal" title="Create playlist">
                                      +
                                    </button>
                                </div>
                                <template v-else>
                                    <div
                                        v-for="playlistEl in playlistMenuItems"
                                        :key="playlistEl.id"
                                        class="py-2 genre-element playlist-item-row"
                                        :class="{ 'is-playing': playlistEl.isPlayingSource }"
                                    >
                                        <div
                                            class="d-flex fs-13 playlist-item-name"
                                            :class="{ 'opacity-05': !playlistEl.active && !playlistEl.isPlayingSource }"
                                            @click.stop="onPlaylistClick(playlistEl)"
                                        >
                                            <div>{{ playlistEl.name || 'Untitled' }}</div>
                                        </div>
                                        <button
                                            type="button"
                                            class="playlist-play-btn"
                                            :class="{ active: playlistEl.isPlayingSource }"
                                            :disabled="playlistPlayBusy"
                                            :title="playlistEl.isPlayingSource ? 'Back to main radio' : 'Play this playlist'"
                                            @click.stop="playFromPlaylist(playlistEl)"
                                        >
                                            <span
                                                class="playlist-play-icon"
                                                :class="{ paused: playlistEl.isPlayingSource }"
                                                aria-hidden="true"
                                            ></span>
                                        </button>
                                    </div>
                                </template>
                                <button v-if="isLoggedIn && playlistMenuItems.length" type="button" class="playlist-create-btn" @click.stop="openCreatePlaylistModal" title="Create playlist">
                                  +
                                </button>
                            </div>
                        </div>
                    </div>
                    <div
                        class="isDesktop"
                        @mouseenter="openPlaylistMenuDesktop"
                        @mouseleave="closePlaylistMenuDesktop"
                    >
                        <div class="repeat-icon" :class="{ 'active': isInAnyPlaylist }">
                            <IconsPlaylist />
                        </div>
                        <div class="playlist-menu-wrap" :class="{ 'is-open': openPlaylists }">
                            <div class="genre-list playlist-list" :class="{ 'close-genres': !openPlaylists }">
                                <div v-if="!isLoggedIn" class="playlist-empty">
                                    <div class="py-2 genre-element playlist-empty-title">Login required</div>
                                    <div class="playlist-empty-text">
                                        Sign in to create playlists and save tracks.
                                    </div>
                                    <button type="button" class="playlist-empty-link" @click.stop="goToLogin">
                                        <span>Login</span>
                                        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" fill="currentColor" viewBox="0 0 16 16" aria-hidden="true">
                                            <path fill-rule="evenodd" d="M8.636 3.5a.5.5 0 0 0-.5-.5H1.5A1.5 1.5 0 0 0 0 4.5v10A1.5 1.5 0 0 0 1.5 16h10a1.5 1.5 0 0 0 1.5-1.5V7.864a.5.5 0 0 0-1 0V14.5a.5.5 0 0 1-.5.5h-10a.5.5 0 0 1-.5-.5v-10a.5.5 0 0 1 .5-.5h6.636a.5.5 0 0 0 .5-.5" />
                                            <path fill-rule="evenodd" d="M16 .5a.5.5 0 0 0-.5-.5h-5a.5.5 0 0 0 0 1h3.793L6.146 9.146a.5.5 0 1 0 .708.708L15 1.707V5.5a.5.5 0 0 0 1 0z" />
                                        </svg>
                                    </button>
                                </div>
                                <div v-else-if="!playlistMenuItems.length" class="playlist-empty">
                                    <div class="py-2 genre-element playlist-empty-title">No playlists</div>
                                    <div class="playlist-empty-text">
                                        Create a playlist first, then you can add this track.
                                    </div>
                                    <button type="button" class="playlist-create-btn" @click.stop="openCreatePlaylistModal" title="Create playlist">
                                      +
                                    </button>
                                </div>
                                <template v-else>
                                    <div
                                        v-for="playlistEl in playlistMenuItems"
                                        :key="playlistEl.id"
                                        class="py-2 genre-element playlist-item-row"
                                        :class="{ 'is-playing': playlistEl.isPlayingSource }"
                                    >
                                        <div
                                            class="d-flex fs-13 playlist-item-name"
                                            :class="{ 'opacity-05': !playlistEl.active && !playlistEl.isPlayingSource }"
                                            @click="onPlaylistClick(playlistEl)"
                                        >
                                            <div>{{ playlistEl.name || 'Untitled' }}</div>
                                        </div>
                                        <button
                                            type="button"
                                            class="playlist-play-btn"
                                            :class="{ active: playlistEl.isPlayingSource }"
                                            :disabled="playlistPlayBusy"
                                            :title="playlistEl.isPlayingSource ? 'Back to main radio' : 'Play this playlist'"
                                            @click.stop="playFromPlaylist(playlistEl)"
                                        >
                                            <span
                                                class="playlist-play-icon"
                                                :class="{ paused: playlistEl.isPlayingSource }"
                                                aria-hidden="true"
                                            ></span>
                                        </button>
                                    </div>
                                </template>
                                <button v-if="isLoggedIn && playlistMenuItems.length" type="button" class="playlist-create-btn" @click.stop="openCreatePlaylistModal" title="Create playlist">
                                  +
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <div ref="voiceControlItem" class="voice-control-item " :class="{ 'show': !notShowing }">
                    <input v-model="volume" @input="updateVolume" type="range" class="voice-slider" id="voiceRange"
                        min="0" max="100">
                </div>

                <div ref="boxWrapper" class="box-wrapper curve">
                    <div @click="playMusic()" class="cover-music">
                        <h1 v-if="!coverMusic || !isCoverLoaded" class="back-logo dance-baby-text">
                            <div class="font-days cover-text">
                                DANCE BABY RADIO
                            </div>
                        </h1>

                        <img v-if="!coverMusic || !isCoverLoaded" class="curve radio-poster"
                            :class="{ 'shine-me': storeSimple.isPlaying }" src="/images/background-dance-1.jpg"
                            alt="Dance Baby Radio — electronic music, dance, Persian music, موزیک الکترونیک و رادیو موزیک">

                        <img v-if="!!coverMusic && !isEmpty" class="curve cover"
                            :class="{ 'shine-me  ': storeSimple.isPlaying, 'loading': !isCoverLoaded, 'loaded': isCoverLoaded }"
                            :src="coverMusic"
                            :alt="`${currentOriginTrack?.title || 'Track'} — ${currentOriginTrack?.artist || 'Dance Baby Radio'} | electronic dance music`"
                            @load="isCoverLoaded = true" @error="coverMusic = ''">

                        <div v-if="!!currentOriginTrack && !isLoading"
                            :class="{ 'opacity-0': storeSimple.isPlaying }" @click.stop="playMusic()"
                            class="play-button-box">
                            <div class="inner">
                                <div class="play-shape">
                                    <div class='button-icon' :class="{ 'paused': storeSimple.isPlaying }"></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="">
                        <svg class="loading-svg" v-if="isLoading" xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 200 200">
                            <circle fill="none" stroke-opacity="1" stroke="#64EEFF" stroke-width=".5" cx="100" cy="100"
                                r="0">
                                <animate attributeName="r" calcMode="spline" dur="2" values="1;80" keyTimes="0;1"
                                    keySplines="0 .2 .5 1" repeatCount="indefinite"></animate>
                                <animate attributeName="stroke-width" calcMode="spline" dur="2" values="0;25"
                                    keyTimes="0;1" keySplines="0 .2 .5 1" repeatCount="indefinite"></animate>
                                <animate attributeName="stroke-opacity" calcMode="spline" dur="2" values="1;0"
                                    keyTimes="0;1" keySplines="0 .2 .5 1" repeatCount="indefinite"></animate>
                            </circle>
                        </svg>
                    </div>
                    <input
                        v-model="currentTime"
                        :max="duration"
                        :disabled="isLiveMode"
                        @input="onSliderInput"
                        @change="onSliderChange"
                        type="range"
                        class="slider"
                        :class="{ 'live-locked': isLiveMode }"
                        id="myRange"
                    >
                    <div class="d-flex justify-space-between max-h-100 overflow-hidden text-10 fs-9 transit"
                        :class="{ 'max-h-0': notShowing }">
                        <div class="pt-2 pl-1 text-left fs-12 titles">
                            <NuxtLink
                                v-if="currentPlayingTrack?.id && !isHostVoicePlaying"
                                :to="`/track/${currentPlayingTrack.id}`"
                                class="titles-text track-title-link"
                                title="Open this track's link (repeat on)"
                                @click.stop
                            >{{ currentPlayingTrack?.title }}</NuxtLink>
                            <div v-else class="titles-text">{{ originAudio ? currentSupportTrack?.title : currentOriginTrack?.title }}</div>
                            <div>{{ originAudio ? currentSupportTrack?.artist : currentOriginTrack?.artist }}</div>
                        </div>
                        <span class="time-display">{{ formatTime(currentTime) }} / {{ formatTime(duration) }}</span>
                    </div>

                    <audio ref="myMusic" class="my-music d-none" preload="auto" crossorigin="anonymous" @timeupdate="updateRange" @ended="onOriginEnded"></audio>
                    <audio ref="myMusicSupport" class="my-music-support d-none" preload="auto" crossorigin="anonymous" @timeupdate="updateRangeSupport"
                        @ended="onSupportEnded"></audio>

                </div>
            </div>

            <div
                v-show="!isLiveMode"
                @click.stop="isNextLoading ? null : playNextMusic()"
                :class="{ 'is-next-loading': isNextLoading }"
                class="next-button-box"
            >
                <div class="inner">
                    <svg v-if="isNextLoading" class="next-loading-svg" xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 200 200">
                        <circle fill="none" stroke-opacity="1" stroke="#64EEFF" stroke-width=".5" cx="100" cy="100"
                            r="0">
                            <animate attributeName="r" calcMode="spline" dur="2" values="1;80" keyTimes="0;1"
                                keySplines="0 .2 .5 1" repeatCount="indefinite"></animate>
                            <animate attributeName="stroke-width" calcMode="spline" dur="2" values="0;25"
                                keyTimes="0;1" keySplines="0 .2 .5 1" repeatCount="indefinite"></animate>
                            <animate attributeName="stroke-opacity" calcMode="spline" dur="2" values="1;0"
                                keyTimes="0;1" keySplines="0 .2 .5 1" repeatCount="indefinite"></animate>
                        </circle>
                    </svg>
                    <template v-else>
                        <div class="play-shape">
                            <div class='button-icon smaller'></div>
                        </div>
                        <div class="play-shape">
                            <div class='button-icon smaller'></div>
                        </div>
                    </template>
                </div>
            </div>

            <div v-show="!isLiveMode" :class="'isMobile'" @click.stop="toggleGenresMenu" class="px-1 py-1 genre-button-box">
                <div class="inner fs-10">
                    <span class="text-genre">GENRE</span>
                    <div class="position-relative h-0">
                        <div class="genre-list" :class="{ 'close-genres': !openGenres }" @click.stop>
                            <div v-for="genreEl in genres" :key="genreEl.genre" class="py-2 genre-element">
                                <div class="d-flex fs-13 genre-row" :class="{ 'opacity-05': !genreEl.active }">
                                    <div class="genre-label" @click.stop="activeGenre(genreEl)">
                                        {{ genreEl.text }}
                                    </div>
                                    <button
                                        v-if="genreEl.children?.length"
                                        type="button"
                                        class="genre-expand"
                                        :class="{ 'is-expanded': expandedGenre === genreEl.genre }"
                                        :aria-expanded="expandedGenre === genreEl.genre"
                                        :aria-label="'Toggle ' + genreEl.text + ' sub-genres'"
                                        @click.stop="toggleGenreChildren(genreEl)"
                                    >
                                        <span class="genre-expand-icon" aria-hidden="true"></span>
                                    </button>
                                </div>
                                <div v-if="genreEl.children?.length" class="genre-children"
                                    :class="{ 'is-expanded': expandedGenre === genreEl.genre }">
                                    <div class="genre-children-inner">
                                        <div v-for="child in genreEl.children" :key="child.genre" class="py-1 genre-child">
                                            <div class="d-flex fs-13" :class="{ 'opacity-05': !child.active }"
                                                @click.stop="activeGenre(child, genreEl)">
                                                <div>{{ child.text }}</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <div v-show="!isLiveMode" :class="'isDesktop'" @mouseenter="openGenres = true" @mouseleave="closeGenresMenu"
                class="px-1 py-1 genre-button-box">
                <div class="inner fs-10">
                    <span class="text-genre">GENRE</span>
                    <div class="position-relative h-0">
                        <div class="genre-list" :class="{ 'close-genres': !openGenres }">
                            <div v-for="genreEl in genres" :key="genreEl.genre" class="py-2 genre-element"
                                @pointerenter="hoverGenreChildren($event, genreEl)"
                                @pointerleave="leaveGenreChildren($event, genreEl)">
                                <div class="d-flex fs-13 genre-row" :class="{ 'opacity-05': !genreEl.active }">
                                    <div class="genre-label" @click.stop="activeGenre(genreEl)">
                                        {{ genreEl.text }}
                                    </div>
                                    <button
                                        v-if="genreEl.children?.length"
                                        type="button"
                                        class="genre-expand"
                                        :class="{ 'is-expanded': expandedGenre === genreEl.genre }"
                                        :aria-expanded="expandedGenre === genreEl.genre"
                                        :aria-label="'Toggle ' + genreEl.text + ' sub-genres'"
                                        @click.stop="toggleGenreChildren(genreEl)"
                                    >
                                        <span class="genre-expand-icon" aria-hidden="true"></span>
                                    </button>
                                </div>
                                <div v-if="genreEl.children?.length" class="genre-children"
                                    :class="{ 'is-expanded': expandedGenre === genreEl.genre }">
                                    <div class="genre-children-inner">
                                        <div v-for="child in genreEl.children" :key="child.genre" class="py-1 genre-child">
                                            <div class="d-flex fs-13" :class="{ 'opacity-05': !child.active }"
                                                @click.stop="activeGenre(child, genreEl)">
                                                <div>{{ child.text }}</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <WelcomeModal :is-ready="isAudioReady" @letsGo="playMusic()" v-if="letsGoModal" />
    </div>
    <!-- Inline create playlist modal from the player hover menu -->
    <Teleport to="body">
      <div v-if="showCreatePlaylistModal" class="modal-backdrop" @click.self="closeCreatePlaylistModal">
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="player-create-playlist-title">
          <h2 id="player-create-playlist-title">New playlist</h2>
          <p class="modal-sub">Give your playlist a name</p>

          <form @submit.prevent="handleCreatePlaylist">
            <input
              ref="playlistNameInput"
              v-model="newPlaylistName"
              type="text"
              maxlength="80"
              placeholder="e.g. Night Drive"
              class="modal-input"
              :disabled="creatingPlaylist"
            />
            <p v-if="createPlaylistError" class="create-error">{{ createPlaylistError }}</p>

            <div class="modal-actions">
              <button type="button" class="ghost-btn" :disabled="creatingPlaylist" @click="closeCreatePlaylistModal">
                Cancel
              </button>
              <button type="submit" class="primary-btn" :disabled="creatingPlaylist || !newPlaylistName.trim()">
                {{ creatingPlaylist ? 'Creating...' : 'Create' }}
              </button>
            </div>
          </form>
        </div>
      </div>
    </Teleport>
</template>


<style lang="scss" scoped>
.PlayerMain {
    height: 100%;
    min-height: 100%;

    .box-wrapper {
        background: rgba(8, 14, 16, 0.88);
        box-shadow: 0 0 30px #111a1e;
        display: inline-block;
        // Pin the frame to the cover width (300px cover + 18px*2 padding +
        // 1px*2 border) so a long title can never stretch the cadre. The
        // player-box shrink-wraps its content, so without this cap the
        // title/timer row drives the frame wider than the cover on desktop.
        max-width: 338px;
        // min-width: 300px;
        padding: 18px;
        position: relative;
        text-align: center;
        width: 100%;
        z-index: 200;
        border: solid 1px #003e47;

        // @media only screen and (max-width: 768px) {
        //     padding-top: 40px;
        // }

        // Mobile: drop the 338px desktop cap — the frame takes almost the
        // full screen width (a small margin each side), capped at 560px
        // so tablets don't get a giant poster. Centred as a block.
        @media (max-width: 768px) {
            display: block;
            max-width: 560px;
            margin-inline: auto;
            padding: 12px;
        }
    }

    .shine-me {
        box-shadow: 0 0 9px 2px #84f3ff29;
    }

    .main-container {
        height: 100%;
        width: 100%;
        position: relative;
        overflow: hidden;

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
        }

        .video-wrap {
            position: absolute;
            width: 100%;
            height: 100%;
            top: 0;
            bottom: 0;
            left: 0;
            right: 0;
            z-index: 2;
            opacity: 0.5;
            overflow: hidden;

            video {
                width: 100vw;
                height: 100vh;
                object-fit: cover;

            }
        }

        // .video-content {
        //     position: absolute;
        //     top: 50%;
        //     left: 50%;
        //     transform: translate(-50%, -50%);
        //     min-width: 100%;
        //     min-height: 100%;
        //     width: auto;
        //     height: auto;
        //     object-fit: cover;
        //     z-index: -1;
        // }

        .back-dark {
            position: absolute;
            background: rgba(36, 36, 36, 0.89);
            width: 100%;
            top: 0;
            bottom: 0;
            left: 0;
            right: 0;
            z-index: 2;

            &.no-image {
                background: rgb(36 36 36 / 67%);
            }
        }

        .bg-stars {
            opacity: 0.5;
        }

        .player-box {
            position: absolute;
            left: 50%;
            top: 50%;
            transform: translate(-50%, -50%);
            z-index: 5;
            padding: 16px;
            box-sizing: border-box;
            text-align: center;

            // Mobile, like a pro player (Spotify / Apple Music): the frame
            // spans the screen, so the poster below can take almost the
            // full width. The box stays vertically centred, leaving
            // roughly 10-15% breathing room top and bottom.
            @media (max-width: 768px) {
                width: 100%;
                padding: 12px;
            }
        }

        .cover-music {
            position: relative;
            display: inline-block;
        //    min-height: 300px;
            width: 100%;

            @media (max-width: 768px) {

                .play-button-box {
                    width: 180px !important;
                    height: 180px !important;
                }

                // Mobile poster, pro-player size: the 300px desktop cap is
                // lifted so the square fills the near-full-width frame
                // (about 87% of a phone screen, small margins each side),
                // capped at 480px on tablets. aspect-ratio keeps it a
                // perfect square at every width.
                .cover,
                .radio-poster {
                    max-width: 480px;
                }
            }

            .cover {
                // Fluid square poster: fills the frame on mobile, caps at
                // 300px on desktop. aspect-ratio (not a fixed height) is
                // what keeps it a perfect square at every width — the old
                // fixed 300x300px got squeezed out of shape on narrow
                // phones, where the frame is narrower than 300px.
                display: block;
                width: 100%;
                max-width: 300px;
                aspect-ratio: 1 / 1;
                height: auto;
                object-fit: cover;
                margin-inline: auto;
                transition: width 0.5s ease, height 0.5s ease;

                &.loading {
                    width: 0;
                    height: 0;
                }

                &.loaded {
                    width: 100%;
                }
            }

            // Same fluid square for the fallback poster (no cover art):
            // without any sizing it rendered at its natural size and could
            // overflow the frame or deform on mobile.
            .radio-poster {
                display: block;
                width: 100%;
                max-width: 300px;
                aspect-ratio: 1 / 1;
                height: auto;
                object-fit: cover;
                margin-inline: auto;
            }

            .play-button-box {
                width: 220px;
                height: 220px;
                background-color: rgba(10, 22, 26, 0.82);
                position: absolute;
                bottom: 50%;
                transform: translate(-50%, 50%);
                left: 50%;
                border-radius: 50%;
                opacity: 0.4;
                cursor: pointer;
                box-shadow:
                    0 14px 36px rgba(6, 18, 22, 0.55),
                    0 0 28px rgba(132, 243, 255, 0.14),
                    0 0 1px rgba(132, 243, 255, 0.22);
                transition: opacity 0.35s ease, box-shadow 0.35s ease;

                &:hover {
                    opacity: 1;
                    box-shadow:
                        0 16px 40px rgba(6, 18, 22, 0.65),
                        0 0 36px rgba(132, 243, 255, 0.3),
                        0 0 1px rgba(132, 243, 255, 0.4);
                }

                .inner {
                    position: relative;
                    height: 100%;
                    display: flex;
                    align-items: center;
                    justify-content: center;

                }

                .triangle {
                    width: 0px;
                    height: 0px;
                    margin-left: 5px;
                    border-style: solid;
                    border-width: 0 10px 15px 10px;
                    border-color: transparent transparent #7fc1d5 transparent;
                    transform: rotate(90deg);
                }

            }


        }
    }

    .next-button-box {
        background-color: rgba(10, 22, 26, 0.9);
        border-radius: 7px;
        bottom: 27px;
        cursor: pointer;
        height: 89px;
        opacity: 1;
        position: absolute;
        right: 20px;
        width: 91px;
        z-index: 20;
        scale: 1;
        -webkit-tap-highlight-color: transparent;
        box-shadow:
            0 10px 28px rgba(6, 18, 22, 0.55),
            0 0 18px rgba(132, 243, 255, 0.12),
            0 0 1px rgba(132, 243, 255, 0.25);
        // `scale` is separate from `transform` so mobile slide-in translate is not overwritten.
        transition: transform 0.4s ease, opacity 0.35s ease, box-shadow 0.35s ease, scale 0.22s ease;

        &:active {
            scale: 1.08;
            box-shadow:
                0 12px 32px rgba(6, 18, 22, 0.65),
                0 0 26px rgba(132, 243, 255, 0.28),
                0 0 1px rgba(132, 243, 255, 0.45);
        }

        @media (hover: hover) {
            &:hover {
                scale: 1.08;
                box-shadow:
                    0 12px 32px rgba(6, 18, 22, 0.65),
                    0 0 26px rgba(132, 243, 255, 0.28),
                    0 0 1px rgba(132, 243, 255, 0.45);
            }
        }

        .inner {
            position: relative;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;

        }

        .triangle {
            width: 0px;
            height: 0px;
            margin-left: 5px;
            border-style: solid;
            border-width: 0 10px 15px 10px;
            border-color: transparent transparent #7fc1d5 transparent;
            transform: rotate(90deg);
        }

    }

    .genre-button-box {
        width: 88px;
        height: 88px;
        background-color: transparent;
        position: absolute;
        bottom: 27px;
        left: 20px;
        border-radius: 7px;
        cursor: pointer;
        z-index: 20;
        opacity: 1;
        -webkit-tap-highlight-color: transparent;
        transition: transform 0.4s ease, opacity 0.35s ease;

        // Face scales independently so the dropdown list does not inflate with the button.
        &::before {
            content: '';
            position: absolute;
            inset: 0;
            border-radius: 7px;
            background-color: rgba(10, 22, 26, 0.9);
            box-shadow:
                0 10px 28px rgba(6, 18, 22, 0.55),
                0 0 18px rgba(132, 243, 255, 0.12),
                0 0 1px rgba(132, 243, 255, 0.25);
            z-index: 0;
            pointer-events: none;
            scale: 1;
            transition: scale 0.22s ease, box-shadow 0.35s ease;
        }

        .text-genre {
            font-size: 14px;
            display: inline-block;
            scale: 1;
            transition: scale 0.22s ease;
        }

        &:active::before,
        &:active .text-genre {
            scale: 1.08;
        }

        &:active::before {
            box-shadow:
                0 12px 32px rgba(6, 18, 22, 0.65),
                0 0 26px rgba(132, 243, 255, 0.28),
                0 0 1px rgba(132, 243, 255, 0.45);
        }

        @media (hover: hover) {
            &:hover::before,
            &:hover .text-genre {
                scale: 1.08;
            }

            &:hover::before {
                box-shadow:
                    0 12px 32px rgba(6, 18, 22, 0.65),
                    0 0 26px rgba(132, 243, 255, 0.28),
                    0 0 1px rgba(132, 243, 255, 0.45);
            }
        }

        .inner {
            position: relative;
            z-index: 1;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;

        }

    }


    .slidecontainer {
        width: 100%;
    }

    .slider {
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        height: 5px;
        border-radius: 5px;
        // background: #52dcff;
        background: #58d1ef;
        outline: none;
        opacity: 0.7;
        -webkit-transition: .2s;
        transition: opacity .2s;
        cursor: pointer;
    }

    .slider:hover {
        opacity: 1;
    }

    .slider.live-locked {
        cursor: default;
        pointer-events: none;
        opacity: 0.55;
    }

    .slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        appearance: none;
        width: 15px;
        height: 15px;
        border-radius: 50%;
        background: #4e4e4e;
        cursor: pointer;
    }

    .slider::-moz-range-thumb {
        width: 15px;
        height: 15px;
        border: 0;
        border-radius: 50%;
        background: #4e4e4e;
        cursor: pointer;
    }

    // .slider::-webkit-slider-thumb {
    //     -webkit-appearance: none;
    //     appearance: none;
    //     width: 25px;
    //     height: 25px;
    //     border-radius: 50%;
    //     background: #4e4e4e;
    //     cursor: pointer;
    // }

    .voice-control-item {
        position: absolute;
        left: 35px;
        transition: 0.5s;
        transform: rotate(-90deg);
        opacity: 0;
        z-index: 0;
        width: 0;
        height: 0;
        overflow: hidden;
        background-color: rgba(10, 22, 26, 0.92);
        border-radius: 30px;
        display: flex;
        justify-content: center;
        align-items: center;
        top: 50%;

        &.show {
            left: -125px;
            top: 50%;
            opacity: 1;
            width: 40px;
            height: 30px;
            z-index: 201;
            transition: 0;


            @media only screen and (max-width: 600px) {
                left: 16px;
                top: -19px;
                transform: rotate(0deg);
            }
        }
    }

    .voice-slider {
        -webkit-appearance: none;
        appearance: none;
        width: 86%;
        height: 5px;
        transform-origin: center;
        border-radius: 5px;
        background: #58d1ef;
        outline: none;
        opacity: 0.7;
        -webkit-transition: .2s;
        transition: opacity .2s, height .2s;
        cursor: pointer;

        &:hover {
            opacity: 1;
            height: 9px;
        }

        &::-webkit-slider-thumb {
            -webkit-appearance: none;
            appearance: none;
            width: 15px;
            height: 15px;
            border-radius: 50%;
            background: #4e4e4e;
            cursor: pointer;
            transition: width .2s, height .2s;
        }

        &::-moz-range-thumb {
            width: 15px;
            height: 15px;
            border-radius: 50%;
            background: #4e4e4e;
            cursor: pointer;
            border: none;
            transition: width .2s, height .2s;
        }

        &::-moz-range-track {
            width: 100%;
            height: 5px;
            background: #58d1ef;
            border-radius: 5px;
        }
    }

    // Explicit hover styles for slider thumb
    .voice-slider:hover::-webkit-slider-thumb {
        width: 21px;
        height: 21px;
    }

    .voice-slider:hover::-moz-range-thumb {
        width: 21px;
        height: 21px;
    }

}

.loading-svg {
    width: 200px;
    height: 200px;
    position: absolute;
    bottom: 50%;
    transform: translate(-50%, 85px);
    left: 50%;

}

.next-loading-svg {
    width: 44px;
    height: 44px;
}

.next-button-box.is-next-loading {
    opacity: 0.6;
    cursor: default;

    &:hover,
    &:active {
        scale: 1;
    }

    .button-icon {
        opacity: 0.3;
    }
}

.cover-text {
    width: 250px;
}

.titles {
    color: #23c1d2;
    // Allow shrinking inside the d-flex row so long titles wrap onto new
    // lines instead of stretching the box-wrapper (flex items default to
    // min-width: auto, which is sized by unwrapped content).
    min-width: 0;
    flex: 1 1 auto;

    .titles-text {
        overflow-wrap: anywhere;
        word-break: break-word;
    }

    .track-title-link {
        display: block;
        color: inherit;
        text-decoration: none;
        cursor: pointer;

        &:hover {
            text-decoration: underline;
        }
    }
}

.time-display {
    // Keep the elapsed/total time on a single line, right-aligned, so the
    // long track title is the only thing that wraps within the fixed frame.
    flex: 0 0 auto;
    white-space: nowrap;
    padding-left: 8px;
}

.genre-list {
    position: absolute;
    left: 5px;
    bottom: 25px;
    padding: 10px 13px;
    background: rgba(8, 18, 22, 0.94);
    border: 1px solid rgba(132, 243, 255, 0.14);
    backdrop-filter: blur(8px);
    border-radius: 12px;
    width: 200px;
    box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
    visibility: visible;
    opacity: 1;
    // Only fade — collapsing width/border made a bright flash on desktop hover-open.
    transition: opacity 0.18s ease, visibility 0s linear 0s;

    &.close-genres {
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
        transition: opacity 0.18s ease, visibility 0s linear 0.18s;
    }

    .genre-row {
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-height: 26px;
    }

    .genre-label {
        flex: 1 1 auto;
        min-width: 0;
        cursor: pointer;
    }

    .genre-expand {
        flex: 0 0 26px;
        width: 26px;
        height: 26px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        border: 0;
        border-radius: 5px;
        background: transparent;
        color: rgba(207, 238, 245, 0.7);
        cursor: pointer;
        transition: color 0.18s ease, background 0.18s ease;

        &:hover {
            color: #84f3ff;
            background: rgba(132, 243, 255, 0.08);
        }

        &:focus-visible {
            outline: 1px solid rgba(132, 243, 255, 0.65);
            outline-offset: 2px;
        }
    }

    .genre-expand-icon {
        width: 7px;
        height: 7px;
        border-right: 1.5px solid currentColor;
        border-bottom: 1.5px solid currentColor;
        transform: rotate(45deg) translate(-1px, -1px);
        transition: transform 0.22s ease;

        .genre-expand.is-expanded & {
            transform: rotate(225deg) translate(-1px, -1px);
        }
    }

    .genre-children {
        display: grid;
        grid-template-rows: 0fr;
        margin: 0 0 0 12px;
        padding-left: 10px;
        border-left: 1px solid transparent;
        opacity: 0;
        visibility: hidden;
        transition:
            grid-template-rows 0.22s ease,
            opacity 0.18s ease,
            margin 0.22s ease,
            border-color 0.22s ease,
            visibility 0s linear 0.22s;

        &.is-expanded {
            grid-template-rows: 1fr;
            margin-top: 2px;
            border-left-color: rgba(132, 243, 255, 0.28);
            opacity: 1;
            visibility: visible;
            transition:
                grid-template-rows 0.22s ease,
                opacity 0.18s ease,
                margin 0.22s ease,
                border-color 0.22s ease,
                visibility 0s linear 0s;
        }
    }

    .genre-children-inner {
        min-height: 0;
        overflow: hidden;
    }

    .genre-child {
        cursor: pointer;
    }

    &.playlist-list {
        position: relative;
        left: auto;
        right: auto;
        bottom: auto;
        top: auto;
        width: 250px;
        min-width: 250px;
        min-height: 120px;
        white-space: normal;
    }
}

.playlist-menu-wrap {
    pointer-events: none;

    &.is-open {
        pointer-events: auto;
    }
}

.playlist-empty {
    padding: 2px 0 4px;
}

.playlist-empty-title {
    font-size: 13px;
    font-weight: 600;
    opacity: 1;
    color: #84f3ff;
}

.playlist-empty-text {
    font-size: 12px;
    line-height: 1.45;
    opacity: 0.8;
    margin: 2px 0 12px;
    color: #84f3ff;
}

.playlist-empty-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 7px 11px;
    border: 1px solid rgba(132, 243, 255, 0.45);
    border-radius: 7px;
    background: rgba(10, 22, 26, 0.92);
    color: #84f3ff;
    font-size: 12px;
    cursor: pointer;

    &:hover {
        border-color: rgba(132, 243, 255, 0.85);
        background: rgba(10, 22, 26, 0.98);
    }
}

.playlist-item-row {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: 2px 0;
    padding: 8px 10px;
    border-radius: 10px;
    border: 1px solid rgba(132, 243, 255, 0.08);
    background: rgba(6, 16, 20, 0.55);
    overflow: hidden;
    isolation: isolate;
    transition:
        background 0.25s ease,
        border-color 0.25s ease,
        box-shadow 0.25s ease,
        transform 0.2s ease;

    &::before {
        content: '';
        position: absolute;
        inset: 0;
        z-index: -1;
        opacity: 0;
        background:
            linear-gradient(120deg, rgba(132, 243, 255, 0.18), rgba(8, 40, 44, 0.35) 55%, rgba(132, 243, 255, 0.08));
        transition: opacity 0.25s ease;
    }

    &:hover {
        border-color: rgba(132, 243, 255, 0.28);
        box-shadow: inset 0 0 0 1px rgba(132, 243, 255, 0.08);
        transform: translateX(1px);

        &::before {
            opacity: 1;
        }

        .playlist-item-name {
            opacity: 1;
            color: #e8fbff;
        }
    }

    &.is-playing {
        border-color: rgba(132, 243, 255, 0.45);
        box-shadow:
            inset 0 0 0 1px rgba(132, 243, 255, 0.12),
            0 0 16px rgba(132, 243, 255, 0.12);
        background:
            linear-gradient(115deg, rgba(132, 243, 255, 0.22), rgba(10, 48, 56, 0.72) 48%, rgba(132, 243, 255, 0.1));

        &::before {
            opacity: 0;
        }

        .playlist-item-name {
            opacity: 1;
            color: #d8f6ff;
            font-weight: 600;
        }
    }
}

.playlist-item-name {
    flex: 1;
    min-width: 0;
    cursor: pointer;
    transition: color 0.2s ease, opacity 0.2s ease;

    > div {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
}

.playlist-play-btn {
    flex-shrink: 0;
    width: 28px;
    height: 28px;
    border-radius: 999px;
    border: 1px solid rgba(132, 243, 255, 0.35);
    background: rgba(132, 243, 255, 0.12);
    color: #84f3ff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.2s ease, border-color 0.2s ease, transform 0.15s ease, box-shadow 0.2s ease;

    &:hover:not(:disabled) {
        background: rgba(132, 243, 255, 0.28);
        border-color: rgba(132, 243, 255, 0.7);
        transform: scale(1.06);
    }

    &:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }

    &.active {
        background: rgba(132, 243, 255, 0.5);
        border-color: rgba(132, 243, 255, 0.95);
        box-shadow: 0 0 12px rgba(132, 243, 255, 0.35);
    }
}

.playlist-play-icon {
    width: 0;
    height: 0;
    margin-left: 2px;
    border-top: 5px solid transparent;
    border-bottom: 5px solid transparent;
    border-left: 8px solid currentColor;

    &.paused {
        width: 8px;
        height: 10px;
        margin-left: 0;
        border: none;
        background:
            linear-gradient(currentColor, currentColor) 0 0 / 3px 100% no-repeat,
            linear-gradient(currentColor, currentColor) 100% 0 / 3px 100% no-repeat;
    }
}

@media only screen and (max-width: 768px) {
    .player-box {
        // width: 100%;
    }

    .cover-music {
        // width: 80% !important;
        margin-bottom:10px
    }

    // Off-canvas by default; slide in from corners when chrome is toggled open.
    .next-button-box {
        transform: translate(calc(100% + 28px), calc(100% + 28px));
        opacity: 0;
        pointer-events: none;
    }

    .genre-button-box {
        transform: translate(calc(-100% - 28px), calc(100% + 28px));
        opacity: 0;
        pointer-events: none;
    }

    .main-container.mobile-chrome-visible {
        .next-button-box,
        .genre-button-box {
            transform: translate(0, 0);
            opacity: 1;
            pointer-events: auto;
        }
    }
}



.button-icon {
    box-sizing: border-box;
    width: 0;
    height: 15px;

    border-color: transparent transparent transparent #52dcff;
    transition: 100ms all ease;
    cursor: pointer;
    opacity: 0.7;
    // play state
    border-style: solid;
    border-width: 19px 0 19px 28px;
    margin-left: 6px;

    &.paused {
        border-style: double;
        border-width: 0px 0 0px 12px;
        margin-left: 0px;

    }

    &:hover {
        opacity: 1;
    }

    &.smaller {
        border-width: 8px 0 8px 12px;
        margin-left: 3px;
    }
}

.back-logo {
    position: absolute;
    left: 50%;
    top: 71%;
    transform: translate(-50%, -50%);

}

.max-h-0 {
    max-height: 0 !important;
}

.max-h-100 {
    // Tall enough for a long title wrapping to several lines plus the
    // artist line — the old 100px cap could clip a very long title.
    max-height: 160px;
}

.transit {
    transition: 1s;
}
.playlist-create-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(132, 243, 255, 0.35);
  background: rgba(132, 243, 255, 0.18);
  color: #fff;
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.1s ease, opacity 0.2s ease;
}

.playlist-create-btn:hover:not(:disabled) {
  background: rgba(132, 243, 255, 0.4);
  transform: translateY(-1px);
}

.playlist-create-btn:active {
  transform: scale(0.92);
}

.playlist-create-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.72);
  backdrop-filter: blur(4px);
}

.modal-card {
  width: 100%;
  max-width: 400px;
  padding: 24px;
  border-radius: 16px;
  border: 1px solid rgba(132, 243, 255, 0.22);
  background: rgba(6, 28, 34, 0.96);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
}

.modal-card h2 {
  margin: 0;
  font-size: 20px;
}

.modal-sub {
  margin: 6px 0 18px;
  opacity: 0.65;
  font-size: 13px;
}

.modal-input {
  width: 100%;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid rgba(132, 243, 255, 0.2);
  background: rgba(16, 25, 26, 0.85);
  color: #fff;
  outline: none;
}

.modal-input:focus {
  border-color: rgba(132, 243, 255, 0.55);
}

.create-error {
  margin: 10px 0 0;
  color: #ff8da3;
  font-size: 13px;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}

.primary-btn,
.ghost-btn {
  border-radius: 10px;
  padding: 10px 16px;
  cursor: pointer;
  font-size: 14px;
  transition: background 0.2s ease, opacity 0.2s ease;
}

.primary-btn {
  border: 1px solid rgba(132, 243, 255, 0.35);
  background: rgba(132, 243, 255, 0.28);
  color: #fff;
}

.primary-btn:hover:not(:disabled) {
  background: rgba(132, 243, 255, 0.5);
}

.primary-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.ghost-btn {
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: transparent;
  color: #cfeef5;
}

.ghost-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.06);
}

</style>