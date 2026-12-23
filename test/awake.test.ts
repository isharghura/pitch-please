import { afterEach, describe, expect, it, vi } from 'vitest'
import { ScreenAwake } from '../src/audio'

class FakeLock extends EventTarget {
  released = false
  async release(): Promise<void> {
    if (this.released) return
    this.released = true
    this.dispatchEvent(new Event('release'))
  }
}

/** Like an iPhone: refuses unless the page was being tapped when asked. */
function fakePhone() {
  const phone = { tapping: false, locks: [] as FakeLock[], held: () => phone.locks.filter((l) => !l.released).length }
  vi.stubGlobal('navigator', {
    wakeLock: {
      request: async () => {
        const allowed = phone.tapping
        await Promise.resolve()
        if (!allowed) throw new DOMException('Permission was denied', 'NotAllowedError')
        const lock = new FakeLock()
        phone.locks.push(lock)
        return lock
      },
    },
  })
  return phone
}

afterEach(() => vi.unstubAllGlobals())

describe('ScreenAwake', () => {
  it('gets the lock on a tap after being refused at page load', async () => {
    const phone = fakePhone()
    const awake = new ScreenAwake()
    await awake.on()
    expect(awake.refused).toBe(true)
    phone.tapping = true
    await awake.on()
    expect(awake.refused).toBe(false)
    expect(phone.held()).toBe(1)
  })

  it('is not blocked by an earlier request that is still waiting', async () => {
    const phone = fakePhone()
    const awake = new ScreenAwake()
    const early = awake.on()
    phone.tapping = true
    await Promise.all([early, awake.on()])
    expect(phone.held()).toBe(1)
  })

  it('holds only one lock however many taps, and off() lets it go', async () => {
    const phone = fakePhone()
    phone.tapping = true
    const awake = new ScreenAwake()
    await Promise.all([awake.on(), awake.on(), awake.on()])
    await awake.on()
    expect(phone.held()).toBe(1)
    await awake.off()
    expect(phone.held()).toBe(0)
  })

  it('asks again after the phone takes the lock back', async () => {
    const phone = fakePhone()
    phone.tapping = true
    const awake = new ScreenAwake()
    await awake.on()
    await phone.locks[0].release()
    await awake.on()
    expect(phone.held()).toBe(1)
  })

  it('does not keep a lock that arrives after off()', async () => {
    const phone = fakePhone()
    phone.tapping = true
    const awake = new ScreenAwake()
    const pending = awake.on()
    await awake.off()
    await pending
    expect(phone.held()).toBe(0)
  })
})
