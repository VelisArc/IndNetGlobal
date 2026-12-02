/**
 * Compatibility barrel. Some tooling refers to a module directory's
 * `module.ts`; re-exporting keeps both import paths resolving to the same
 * single Nest module class so it can never be registered twice as two
 * distinct classes.
 */
export { IntercompanyBillingModule } from './ic.module';