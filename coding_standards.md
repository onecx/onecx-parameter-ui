# Coding Standards — onecx-parameter-ui

In this section, the term _parameter_ is the main business topic.

## Architecture

```text
src/app/
  app.module.ts                         # Root application module
  app.component.ts                      # Root standalone component
  app-entrypoint.component.ts           # Standalone entrypoint
  onecx-parameter-remote.module.ts      # Module Federation remote bootstrap
  parameter/
    parameter.module.ts                 # Feature module, routes and providers
    parameter-search/                   # Parameter search page
    parameter-criteria/                 # Parameter search criteria
    parameter-detail/                   # Parameter detail/create/copy/edit dialog
    parameter-delete/                   # Parameter deletion dialog
    usage-search/                       # Parameter usage search
    usage-detail/                       # Parameter usage details
  shared/
    generated/                          # ⚠️ Auto-generated; do not edit
    models/                             # Domain model types
    label.resolver.ts                   # Route breadcrumb resolver
    slot.initializer.ts                 # Initialized SlotService factory
    utils.ts                            # Shared utility object
src/assets/
  api/                                  # OpenAPI specification for apigen
  i18n/                                 # Translation resources
  images/                               # Optional images
src/environments/
```

The project is a hybrid Angular 20 micro-frontend: preserve NgModule bootstrap and feature routing in `app.module.ts` and `parameter.module.ts`, while using standalone components for application components.

### Generated API layer

`src/app/shared/generated/` is entirely generated from `src/assets/api/openapi-bff.yaml`. Do not edit generated files directly. Run `npm run apigen` after changing the API specification.

## Code style

The project uses Prettier and ESLint with the flat config in `eslint.config.mjs`.

- Component selectors use `app-` and kebab-case: `app-parameter-search`.
- Directive selectors use `app` and camelCase.
- Components use `ChangeDetectionStrategy.OnPush`.
- Dependency injection uses `inject()`; remote and dialog contracts keep required decorators.
- `@typescript-eslint/no-explicit-any` is disabled, but prefer typed alternatives.
- English is used for comments, documentation and test names.

### Import order

1. Angular imports
2. RxJS interop imports
3. RxJS imports
4. Third-party imports
5. OneCX imports
6. Local application imports

Separate sections with one blank line and alphabetically order imports from the same module.

## Angular 20 patterns

- Standalone components use `standalone: true`.
- Use `@if`, `@for` and `@switch`; do not add `*ngIf`, `*ngFor` or `*ngSwitch`.
- Do not add `NgIf`, `NgForOf`, `NgSwitch`, `CommonModule` or `BrowserModule` when Angular control flow or a specific pipe is sufficient.
- Writable state uses `signal<T>(initialValue)` and derived state uses `computed(...)`; mark both `readonly`.
- `computed()` must stay pure: no signal writes, side effects or DOM access.
- Convert observables to signals with `toSignal()` where template binding is appropriate.
- Use `takeUntilDestroyed(this.destroyRef)` for subscriptions that require cleanup.
- Use `Subject` plus `switchMap` for cancellable HTTP calls.
- `EventEmitter` is reserved for `@Output()` or external OneCX API contracts; use `Subject` for internal events.
- Do not migrate the app to zoneless change detection.

### Existing API compatibility

The existing parameter code still uses `@Input()`, `@Output()` and `@ViewChild()` decorators. Match the style of the file being changed until a dedicated signals migration is requested.

Remote components keep `@Input() set ocxRemoteComponentConfig(...)` as required by `ocxRemoteComponent` and `ocxRemoteWebcomponent`.

## HTML and accessibility

Every interactive element, including `p-button`, `input`, links and controls, must have an `id`, `[ariaLabel]` and `[pTooltip]` where applicable.

Parameter element IDs use the `pam_` prefix. Follow the existing structure:

- search: `pam_search_<area>`
- detail: `pam_detail_<area>`
- delete: `pam_delete_<area>`
- usage search/detail: `pam_usage_search_<area>` and `pam_usage_detail_<area>`
- calculated row values use `[id]` bindings

```html
<p-button
  id="pam_usage_search_action_reload"
  [ariaLabel]="'ACTIONS.SEARCH.RELOAD' | translate"
  [pTooltip]="'ACTIONS.SEARCH.RELOAD' | translate"
  (onClick)="reload()"
/>
```

Do not hard-code user-visible text. Use i18n keys and the OneCX translation pipeline.

## Locale-aware date formatting

Read the current user language from `UserService.lang$.getValue()` and derive the date format consistently:

```typescript
this.dateFormat = this.user.lang$.getValue() === 'de' ? 'dd.MM.yyyy HH:mm:ss' : 'M/d/yy, hh:mm:ss a'
```

## Shared utilities

Keep shared utility functions in `src/app/shared/utils.ts` inside the `Utils` object so Jasmine can spy on methods.

```typescript
export const Utils = {
  mapping_error_status(status: number): number {
    return [400, 401, 403, 404, 500].includes(status) ? status : 0
  },

  limitText(text: string | undefined, limit: number): string {
    if (!text) return ''
    return text.length < limit ? text : text.substring(0, limit) + '...'
  }
}
```

Do not introduce standalone utility exports for functions that need to remain spy-compatible.

## Error handling

Use a single `exceptionKey` property for user-visible HTTP errors and map status codes through `Utils.mapping_error_status()`.

```typescript
public exceptionKey: string | undefined = undefined

catchError((err): Observable<return-type> => {
  this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.PARAMETER'
  console.error('calledMethodName', err)
  return of(return-type)
})
```

Always log the raw error with `console.error('calledMethodName', err)`.

## Data loading

For reloadable lists, use a `BehaviorSubject` for data and a `Subject` as the reload trigger:

```typescript
private readonly dataSubject$ = new BehaviorSubject<RowListGridData[]>([])
public readonly data$ = this.dataSubject$.asObservable()
private readonly loadTrigger$ = new Subject<void>()

constructor() {
  this.loadTrigger$
    .pipe(
      switchMap(() => this.api.search({}).pipe(
        map((data) => data.stream ?? []),
        catchError((err): Observable<array-type[]> => {
          this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status)
          console.error('loadParameters', err)
          return of([])
        }),
        finalize(() => (this.loading = false)),
        takeUntilDestroyed(this.destroyRef)
      ))
    )
    .subscribe((data) => this.dataSubject$.next(data))
}

public loadData(): void {
  this.loadTrigger$.next()
}
```

## Slot mechanism

Use `injectInitializedSlotService()` for initialized cross-micro-frontend slots:

```typescript
private readonly slotService = injectInitializedSlotService()
public readonly isComponentDefined = toSignal(
  this.slotService.isSomeComponentDefinedForSlot('slot-name'),
  { initialValue: false }
)
```

Slot output data is received through `EventEmitter` because `ocx-slot [outputs]` expects emitters:

```typescript
public readonly slotEmitter = new EventEmitter<Workspace[]>()

ngOnInit(): void {
  this.slotEmitter
    .pipe(takeUntilDestroyed(this.destroyRef))
    .subscribe((workspaces) => this.handleSlotData(workspaces))
}
```

## OneCX patterns

- Use `PortalMessageService` for user-visible messages.
- Do not import `ToastModule` or place `<p-toast>` in templates.
- Use `PortalDialogService` and OneCX dialog interfaces for parameter and usage dialogs.
- Use `providePermissionService()` and `provideTranslateTestingService()` in tests.
- Apply a supplied remote base URL to generated API configuration.

## Testing patterns — Karma and Jasmine

- 100% coverage is required for statements, branches, functions and lines in new or changed code.
- Use `TestBed.createComponent()`; do not use shallow rendering or `NO_ERRORS_SCHEMA`.
- Do not stub templates with `overrideComponent({ set: { template: '' } })`.
- Set signal inputs with `fixture.componentRef.setInput('name', value)` and trigger change detection with `fixture.detectChanges()`.
- Reset all spies and reapply default return values in `beforeEach()` before creating the component.
- Use `jasmine.createSpyObj<ServiceType>()`, `jasmine.createSpy()` and `spyOn(...).and.callThrough()` as appropriate.
- Test one behaviour per `it()` block.
- Name tests `should <behaviour> when <condition>`.
- Verify public methods and signals exist before writing tests.
- Use `provideNoopAnimations()` for components that require PrimeNG animations.
- Use real OneCX components in component tests. Use mocks only for genuine portal isolation requirements.

### Standard TestBed setup

```typescript
describe('ParameterSearchComponent', () => {
  let component: ParameterSearchComponent
  let fixture: ComponentFixture<ParameterSearchComponent>

  const apiSpy = jasmine.createSpyObj<ParametersAPIService>('ParametersAPIService', ['searchParameters'])

  const messageSpy = jasmine.createSpyObj<PortalMessageService>('PortalMessageService', ['success', 'error'])

  function initTestComponent(): void {
    fixture = TestBed.createComponent(ParameterSearchComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [
        ParameterSearchComponent,
        TranslateTestingModule.withTranslations({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        }).withDefaultLanguage('en')
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        providePermissionService(),
        provideNoopAnimations(),
        provideRouter([{ path: '', component: ParameterSearchComponent }])
      ]
    })
      .overrideComponent(ParameterSearchComponent, {
        add: {
          providers: [
            { provide: ParametersAPIService, useValue: apiSpy },
            { provide: PortalMessageService, useValue: messageSpy }
          ]
        }
      })
      .compileComponents()
  }))

  beforeEach(() => {
    apiSpy.searchParameters.calls.reset()
    messageSpy.success.calls.reset()
    messageSpy.error.calls.reset()
    initTestComponent()
  })

  it('should create the component', () => {
    expect(component).toBeTruthy()
  })
})
```

### Asynchronous tests

- Use native `async/await` and `await fixture.whenStable()` for standard asynchronous tasks.
- Use Jasmine fake timers only for deterministic delayed behavior; do not use `fakeAsync()` for new tests.
- Do not access private methods through `(component as any).method()`; test behavior through public APIs.

## PrimeFlex and styling

Use PrimeFlex utility classes for layout and spacing. Keep custom CSS in the component SCSS file and reuse `_pam-mixins.scss` for parameter visual conventions.
