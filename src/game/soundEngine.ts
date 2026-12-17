import type { DriveMode } from './types'
import type { SurfaceKind } from './surfaces'

/**
 * Procedural Web Audio synthesizer for Xiaomi SU7 electric dual-motor soundscape:
 * - Futuristic harmonic inverter whine scaling smoothly with speed, throttle & Boost
 * - Dynamic bandpass tire screech on drift slip / hard braking
 * - Velocity-squared aerodynamic wind noise
 * - Physics collision thud & telemetry record chimes
 */
export class Su7SoundEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private motorOsc1: OscillatorNode | null = null
  private motorOsc2: OscillatorNode | null = null
  private motorSubOsc: OscillatorNode | null = null
  private motorGain: GainNode | null = null
  private motorFilter: BiquadFilterNode | null = null
  private tireGain: GainNode | null = null
  private tireFilter: BiquadFilterNode | null = null
  private windGain: GainNode | null = null
  private windFilter: BiquadFilterNode | null = null
  private surfaceGain: GainNode | null = null
  private surfaceFilter: BiquadFilterNode | null = null
  private muted = false
  private started = false

  public unlock(): void {
    if (this.started) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume()
      }
      return
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return

    const ctx = new AudioCtx()
    this.ctx = ctx

    const master = ctx.createGain()
    master.gain.value = this.muted ? 0 : 0.32
    master.connect(ctx.destination)
    this.masterGain = master

    // 1. Electric dual-motor futuristic synth
    const motorFilter = ctx.createBiquadFilter()
    motorFilter.type = 'lowpass'
    motorFilter.frequency.value = 600
    motorFilter.Q.value = 2.2

    const motorGain = ctx.createGain()
    motorGain.gain.value = 0.001
    motorFilter.connect(motorGain)
    motorGain.connect(master)

    const osc1 = ctx.createOscillator()
    osc1.type = 'sawtooth'
    osc1.frequency.value = 75
    const osc1Gain = ctx.createGain()
    osc1Gain.gain.value = 0.25
    osc1.connect(osc1Gain)
    osc1Gain.connect(motorFilter)

    const osc2 = ctx.createOscillator()
    osc2.type = 'triangle'
    osc2.frequency.value = 150
    const osc2Gain = ctx.createGain()
    osc2Gain.gain.value = 0.45
    osc2.connect(osc2Gain)
    osc2Gain.connect(motorFilter)

    const subOsc = ctx.createOscillator()
    subOsc.type = 'sine'
    subOsc.frequency.value = 55
    const subGain = ctx.createGain()
    subGain.gain.value = 0.55
    subOsc.connect(subGain)
    subGain.connect(motorFilter)

    osc1.start()
    osc2.start()
    subOsc.start()

    this.motorOsc1 = osc1
    this.motorOsc2 = osc2
    this.motorSubOsc = subOsc
    this.motorGain = motorGain
    this.motorFilter = motorFilter

    // Shared white noise buffer for tire screech & aero wind
    const bufLen = ctx.sampleRate * 2
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate)
    const data = noiseBuf.getChannelData(0)
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1
    }

    // 2. Tire screech noise
    const tireSrc = ctx.createBufferSource()
    tireSrc.buffer = noiseBuf
    tireSrc.loop = true
    const tireFilter = ctx.createBiquadFilter()
    tireFilter.type = 'bandpass'
    tireFilter.frequency.value = 1150
    tireFilter.Q.value = 5.5
    const tireGain = ctx.createGain()
    tireGain.gain.value = 0
    tireSrc.connect(tireFilter)
    tireFilter.connect(tireGain)
    tireGain.connect(master)
    tireSrc.start()
    this.tireFilter = tireFilter
    this.tireGain = tireGain

    // 3. High-speed aerodynamic wind rush
    const windSrc = ctx.createBufferSource()
    windSrc.buffer = noiseBuf
    windSrc.loop = true
    const windFilter = ctx.createBiquadFilter()
    windFilter.type = 'bandpass'
    windFilter.frequency.value = 320
    windFilter.Q.value = 0.9
    const windGain = ctx.createGain()
    windGain.gain.value = 0
    windSrc.connect(windFilter)
    windFilter.connect(windGain)
    windGain.connect(master)
    windSrc.start()
    this.windFilter = windFilter
    this.windGain = windGain

    // 4. Surface contact noise (gravel crunch / grass / FIA curb rumble)
    const surfaceSrc = ctx.createBufferSource()
    surfaceSrc.buffer = noiseBuf
    surfaceSrc.loop = true
    const surfaceFilter = ctx.createBiquadFilter()
    surfaceFilter.type = 'lowpass'
    surfaceFilter.frequency.value = 420
    surfaceFilter.Q.value = 0.8
    const surfaceGain = ctx.createGain()
    surfaceGain.gain.value = 0
    surfaceSrc.connect(surfaceFilter)
    surfaceFilter.connect(surfaceGain)
    surfaceGain.connect(master)
    surfaceSrc.start()
    this.surfaceFilter = surfaceFilter
    this.surfaceGain = surfaceGain

    this.started = true
  }

  public setMuted(muted: boolean): void {
    this.muted = muted
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.32, this.ctx.currentTime, 0.04)
    }
  }

  public update(params: {
    speedKmh: number
    throttle: number
    regen: number
    boostActive: boolean
    slipIntensity: number
    driveMode: DriveMode
    surface?: SurfaceKind
    surfaceRumble?: number
  }): void {
    if (!this.started || !this.ctx || this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    const speedRatio = Math.min(1.2, params.speedKmh / 240)
    const modeMult =
      params.driveMode === 'sport-plus' ? 1.18 : params.driveMode === 'sport' ? 1.0 : 0.82

    // Electric motor harmonic sweep
    const baseFreq = (68 + speedRatio * 340 + (params.boostActive ? 85 : 0)) * modeMult
    this.motorOsc1?.frequency.setTargetAtTime(baseFreq, now, 0.04)
    this.motorOsc2?.frequency.setTargetAtTime(baseFreq * 1.995, now, 0.04)
    this.motorSubOsc?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05)

    const cutoff =
      280 +
      speedRatio * 1450 +
      params.throttle * 820 +
      (params.boostActive ? 1100 : 0)
    this.motorFilter?.frequency.setTargetAtTime(cutoff, now, 0.05)

    const motorVol =
      params.speedKmh < 1.5 && params.throttle < 0.05
        ? 0.008
        : Math.min(
            0.44,
            0.05 +
              speedRatio * 0.14 +
              params.throttle * 0.16 +
              params.regen * 0.08 +
              (params.boostActive ? 0.12 : 0),
          )
    this.motorGain?.gain.setTargetAtTime(motorVol, now, 0.04)

    // Tire screech
    const screech = Math.min(1, Math.max(0, params.slipIntensity))
    this.tireGain?.gain.setTargetAtTime(screech * 0.24, now, 0.03)
    this.tireFilter?.frequency.setTargetAtTime(980 + screech * 480 + speedRatio * 220, now, 0.05)

    // Wind noise
    const windVol = Math.min(0.26, speedRatio * speedRatio * 0.22)
    this.windGain?.gain.setTargetAtTime(windVol, now, 0.08)
    this.windFilter?.frequency.setTargetAtTime(240 + speedRatio * 750, now, 0.08)

    // Surface contact audio
    const surface = params.surface ?? 'asphalt'
    const rumble = params.surfaceRumble ?? 0
    let surfVol = 0.012 + speedRatio * 0.018
    let surfFreq = 360
    if (surface === 'gravel') {
      surfVol = Math.min(0.3, 0.03 + speedRatio * 0.32)
      surfFreq = 520 + speedRatio * 420
    } else if (surface === 'grass') {
      surfVol = Math.min(0.16, 0.02 + speedRatio * 0.15)
      surfFreq = 240 + speedRatio * 180
    } else if (surface === 'curb') {
      surfVol = Math.min(0.34, rumble * (0.16 + speedRatio * 0.34))
      surfFreq = 125 + rumble * 70
    } else if (surface === 'concrete') {
      surfVol = 0.014 + speedRatio * 0.022
      surfFreq = 320
    }
    this.surfaceGain?.gain.setTargetAtTime(surfVol, now, 0.04)
    this.surfaceFilter?.frequency.setTargetAtTime(surfFreq, now, 0.05)
  }

  public playImpact(strength = 0.6): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return
    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(110 + strength * 60, now)
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.18)
    gain.gain.setValueAtTime(Math.min(0.55, 0.15 + strength * 0.35), now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2)
    osc.connect(gain)
    gain.connect(this.masterGain)
    osc.start(now)
    osc.stop(now + 0.22)
  }

  public playChime(type: 'boost' | 'mode' | 'record'): void {
    if (!this.started || !this.ctx || !this.masterGain || this.muted) return
    const now = this.ctx.currentTime
    const freqs =
      type === 'record'
        ? [587.3, 880, 1174.6]
        : type === 'boost'
          ? [320, 640]
          : [440, 554.4]

    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator()
      const gain = this.ctx!.createGain()
      osc.type = 'sine'
      const t = now + idx * 0.06
      osc.frequency.setValueAtTime(f, t)
      gain.gain.setValueAtTime(0.14, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22)
      osc.connect(gain)
      gain.connect(this.masterGain!)
      osc.start(t)
      osc.stop(t + 0.24)
    })
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
    }
    this.started = false
  }
}
