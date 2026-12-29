// @vitest-environment node
import net from 'node:net'
import { HttpRequestInterceptor } from '#/src/interceptors/http'
import { createRawTestServer } from '#/test/helpers'

const interceptor = new HttpRequestInterceptor()

beforeAll(() => {
  interceptor.apply()
})

afterAll(() => {
  interceptor.dispose()
})

/**
 * @see https://github.com/mswjs/interceptors/issues/894
 */
it('passes through a socket whose client writes after "removeAllListeners()"', async () => {
  await using server = await createRawTestServer(() => {
    return new net.Server((socket) => socket.pipe(socket))
  })

  const socket = net.connect(server.port, server.hostname)
  const dataListener = vi.fn()

  socket.once('connect', () => {
    socket.removeAllListeners()
    socket.on('data', dataListener)
    socket.write('\x01ping')
  })

  await expect
    .poll(() => dataListener)
    .toHaveBeenCalledExactlyOnceWith(Buffer.from('\x01ping'))

  socket.destroy()
})

it('passes through a socket whose server speaks first after "removeAllListeners()"', async () => {
  await using server = await createRawTestServer(() => {
    return new net.Server((socket) => socket.write('greeting'))
  })

  const socket = net.connect(server.port, server.hostname)
  const dataListener = vi.fn()

  socket.once('connect', () => {
    socket.removeAllListeners()
    socket.on('data', dataListener)
  })

  await expect
    .poll(() => dataListener)
    .toHaveBeenCalledExactlyOnceWith(Buffer.from('greeting'))

  socket.destroy()
})

it('removes the consumer listeners on "removeAllListeners()"', async () => {
  await using server = await createRawTestServer(() => new net.Server())

  const socket = net.connect(server.port, server.hostname)
  const listener = vi.fn()
  socket.on('connect', listener).on('data', listener).on('custom', listener)

  socket.removeAllListeners()

  expect(socket.listenerCount('connect')).toBe(0)
  expect(socket.listenerCount('data')).toBe(0)
  expect(socket.listenerCount('custom')).toBe(0)

  socket.destroy()
})
