/**
 * Host half of dsh-wheel-switching.
 *
 * Declares the plugin's persistent preferences so DSH can serve them as the
 * `wheel-switching` settings namespace. The browser half reads and writes
 * them through `configForms`. The selected model and reasoning effort remain
 * DSH session state and are not stored here.
 */
import z from '@deepseek-ai/schemastery'

export const Config = z.object({
  confirm: z.boolean().default(true).volatile(),
  settleMs: z.number().min(200).max(10000).default(1000).volatile(),
  skipPermissionRiskConfirmation: z.boolean().default(false).volatile(),
  modelWheel: z.object({
    default: z.boolean().default(true),
    providers: z.dict(z.boolean()).default({}),
    models: z.dict(z.dict(z.boolean())).default({}),
  }).default({ default: true, providers: {}, models: {} }).volatile(),
})

export function apply(ctx) {
  ctx.inject(['settings'], (scope) => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber), 'wheel-switching: settings presentation')
  })
}
