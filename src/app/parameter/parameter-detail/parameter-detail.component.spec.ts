import { Component } from '@angular/core'
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { FormControlStatus, FormGroup, FormsModule } from '@angular/forms'
import { By } from '@angular/platform-browser'
import { provideNoopAnimations } from '@angular/platform-browser/animations'
import { of, throwError } from 'rxjs'

import { SelectItem } from 'primeng/api'

import { PortalMessageService, UserService } from '@onecx/angular-integration-interface'
import { provideTranslateTestingService } from '@onecx/angular-testing'

import { Parameter, ParametersAPIService } from 'src/app/shared/generated'
import { ParameterDetailComponent } from './parameter-detail.component'
import { ExtendedProduct, ApplicationAbstract } from '../parameter-search/parameter-search.component'

const parameterBase: Parameter = {
  modificationCount: 0,
  id: 'id',
  productName: 'prod1',
  applicationId: 'app1',
  name: 'name',
  displayName: 'displayName',
  description: 'description'
}

const app1: ApplicationAbstract = { appId: 'app1-svc', appName: 'OneCX app svc 1' }
const app2: ApplicationAbstract = { appId: 'app2-svc', appName: 'OneCX app svc 2' }
const allProducts: ExtendedProduct[] = [
  { name: 'product1', displayName: 'Product 1', applications: [app1, app2] },
  { name: 'product2', displayName: 'Product 2', applications: [app2] }
]
const allProductsSI: SelectItem[] = [
  { label: 'Product 1', value: 'product1' },
  { label: 'Product 2', value: 'product2' }
]
const appOptionsP1: SelectItem[] = [
  { label: app1.appName, value: app1.appId },
  { label: app2.appName, value: app2.appId }
]

describe('ParameterDetailComponent', () => {
  let component: ParameterDetailComponent
  let fixture: ComponentFixture<ParameterDetailComponent>

  const msgServiceSpy = jasmine.createSpyObj<PortalMessageService>('PortalMessageService', ['success', 'error'])
  const apiServiceSpy = {
    getParameterById: jasmine.createSpy('getParameterById').and.returnValue(of({})),
    createParameter: jasmine.createSpy('createParameter').and.returnValue(of({})),
    updateParameter: jasmine.createSpy('updateParameter').and.returnValue(of({}))
  }
  const mockUserService = { lang$: { getValue: jasmine.createSpy('getValue') } }

  function initializeComponent(): void {
    fixture = TestBed.createComponent(ParameterDetailComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [],
      imports: [ParameterDetailComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNoopAnimations(), // render p-dialog content synchronously without animation waits
        provideTranslateTestingService({
          de: require('/src/assets/i18n/de.json'),
          en: require('/src/assets/i18n/en.json')
        })
      ]
    })
      .overrideComponent(ParameterDetailComponent, {
        add: {
          providers: [
            { provide: UserService, useValue: mockUserService },
            { provide: PortalMessageService, useValue: msgServiceSpy },
            { provide: ParametersAPIService, useValue: apiServiceSpy }
          ]
        }
      })
      .compileComponents()
    // reset
    msgServiceSpy.success.calls.reset()
    msgServiceSpy.error.calls.reset()
    // to spy data: reset
    apiServiceSpy.getParameterById.calls.reset()
    apiServiceSpy.createParameter.calls.reset()
    apiServiceSpy.updateParameter.calls.reset()
    // to spy data: refill with neutral data
    apiServiceSpy.getParameterById.and.returnValue(of({}))
    apiServiceSpy.createParameter.and.returnValue(of({}))
    apiServiceSpy.updateParameter.and.returnValue(of({}))
  }))

  beforeEach(() => {
    initializeComponent()
    component.visible = true
    component.allProducts = allProducts
  })

  afterEach(() => {
    component.formGroup.reset()
  })

  describe('construction', () => {
    it('should create', () => {
      expect(component).toBeTruthy()
    })

    it('should not initialize if dialog is not open', () => {
      expect(component).toBeTruthy()
      component.visible = false
      component.ngOnChanges()
    })
  })

  describe('ngOnChange - init form', () => {
    describe('VIEW basics', () => {
      beforeEach(() => {
        component.visible = true
      })

      it('should reject initializing if dialog is not open', () => {
        component.visible = false

        component.ngOnChanges()

        expect(apiServiceSpy.getParameterById).not.toHaveBeenCalled()
      })

      it('should reject initializing if data is missed', () => {
        apiServiceSpy.getParameterById.and.returnValue(of({}))
        component.parameter = undefined
        component.changeMode = 'VIEW'

        component.ngOnChanges()

        expect(apiServiceSpy.getParameterById).not.toHaveBeenCalled()
      })

      it('should prepare viewing a parameter - successful', () => {
        const p: Parameter = { ...parameterBase, value: 'text' }
        apiServiceSpy.getParameterById.and.returnValue(of(p))
        component.parameter = p
        component.changeMode = 'VIEW'

        component.ngOnChanges()

        expect(apiServiceSpy.getParameterById).toHaveBeenCalled()
        expect(component.loading).toBeFalse()
        expect(component.formGroup.disabled).toBeTrue()
        expect(component.formGroup.controls['name'].value).toBe(p.name)
        expect(component.productOptions).toEqual(allProductsSI)
      })

      it('should prepare viewing a parameter - failed: missing id', () => {
        const p: Parameter = { ...parameterBase, id: undefined, value: 'text' }
        apiServiceSpy.getParameterById.and.returnValue(of({}))
        component.parameter = p
        component.changeMode = 'VIEW'

        component.ngOnChanges()

        expect(apiServiceSpy.getParameterById).not.toHaveBeenCalled()
      })

      it('should prepare viewing a parameter - failed', () => {
        const errorResponse = { status: 403, statusText: 'No permissions' }
        apiServiceSpy.getParameterById.and.returnValue(throwError(() => errorResponse))
        component.parameter = parameterBase
        component.changeMode = 'VIEW'
        spyOn(component.formGroup, 'reset')
        spyOn(console, 'error')

        component.ngOnChanges()

        expect(apiServiceSpy.getParameterById).toHaveBeenCalled()
        expect(component.formGroup.reset).toHaveBeenCalled()
        expect(component.formGroup.disabled).toBeTrue()
        expect(component.exceptionKey).toBe('EXCEPTIONS.HTTP_STATUS_' + errorResponse.status + '.PARAMETER')
        expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: component.exceptionKey })
        expect(console.error).toHaveBeenCalledWith('getParameterById', errorResponse)
      })
    })

    describe('VIEW extras', () => {
      beforeEach(() => {
        component.visible = true
      })

      it('should display string - default', () => {
        const p: Parameter = { ...parameterBase, value: 'text' }
        apiServiceSpy.getParameterById.and.returnValue(of(p))
        component.parameter = p
        component.changeMode = 'VIEW'

        component.ngOnChanges()

        expect(component.formGroup.controls['valueType'].value).toBe('STRING')
        expect(component.formGroup.controls['value'].value).toBe(p.value)
      })

      it('should display boolean', () => {
        const p: Parameter = { ...parameterBase, value: false }
        apiServiceSpy.getParameterById.and.returnValue(of(p))
        component.parameter = p
        component.changeMode = 'VIEW'

        component.ngOnChanges()

        expect(component.formGroup.controls['valueType'].value).toBe('BOOLEAN')
        expect(component.formGroup.controls['valueBoolean'].value).toBe(p.value)
      })

      it('should display number', () => {
        const p: Parameter = { ...parameterBase, value: 123 }
        apiServiceSpy.getParameterById.and.returnValue(of(p))
        component.parameter = p
        component.changeMode = 'VIEW'

        component.ngOnChanges()

        expect(component.formGroup.controls['valueType'].value).toBe('NUMBER')
        expect(component.formGroup.controls['value'].value).toBe(p.value)
      })

      it('should display string', () => {
        const p: Parameter = { ...parameterBase, value: 'text' }
        apiServiceSpy.getParameterById.and.returnValue(of(p))
        component.parameter = p
        component.changeMode = 'VIEW'

        component.ngOnChanges()

        expect(component.formGroup.controls['valueType'].value).toBe('STRING')
        expect(component.formGroup.controls['value'].value).toBe(p.value)
      })

      it('should display object', () => {
        const p: Parameter = { ...parameterBase, value: {} }
        apiServiceSpy.getParameterById.and.returnValue(of(p))
        component.parameter = p
        component.changeMode = 'VIEW'

        component.ngOnChanges()

        expect(component.formGroup.controls['valueType'].value).toBe('OBJECT')
      })
    })

    describe('EDIT', () => {
      it('should prepare editing a parameter - successful', () => {
        const p: Parameter = { ...parameterBase, value: 'text' }
        apiServiceSpy.getParameterById.and.returnValue(of(p))
        component.changeMode = 'EDIT'
        component.parameter = p

        component.ngOnChanges()

        expect(apiServiceSpy.getParameterById).toHaveBeenCalled()
        expect(component.loading).toBeFalse()
        expect(component.formGroup.enabled).toBeTrue()
        expect(component.formGroup.controls['name'].value).toEqual(p.name)
      })

      it('should prepare editing a parameter - failed: id missed', () => {
        const p: Parameter = { ...parameterBase, id: undefined }
        component.changeMode = 'EDIT'
        component.parameter = p

        component.ngOnChanges()

        expect(apiServiceSpy.getParameterById).not.toHaveBeenCalled()
      })

      it('should display error if getting the parameter fails', () => {
        const errorResponse = { status: 404, statusText: 'Not Found' }
        apiServiceSpy.getParameterById.and.returnValue(throwError(() => errorResponse))
        component.changeMode = 'EDIT'
        component.parameter = parameterBase
        spyOn(console, 'error')

        component.ngOnChanges()

        expect(component.exceptionKey).toEqual('EXCEPTIONS.HTTP_STATUS_' + errorResponse.status + '.PARAMETER')
        expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: component.exceptionKey })
        expect(console.error).toHaveBeenCalledWith('getParameterById', errorResponse)
      })
    })

    describe('CREATE', () => {
      it('should prepare copying a parameter - start with data from other parameter', () => {
        component.changeMode = 'CREATE'
        component.parameter = parameterBase // will be rejected due to filled

        component.ngOnChanges()

        expect(apiServiceSpy.getParameterById).not.toHaveBeenCalled()

        component.parameter = undefined // correct

        component.ngOnChanges()

        expect(component.formGroup.enabled).toBeTrue()
        expect(component.formGroup.controls['name'].value).toBeNull()
      })

      it('should prepare creating a parameter - start with empty form', () => {
        component.changeMode = 'CREATE'
        component.parameter = undefined
        spyOn(component.formGroup, 'reset')

        component.ngOnChanges()

        expect(component.formGroup.reset).toHaveBeenCalled()
        expect(component.formGroup.enabled).toBeTrue()
        expect(component.formGroup.controls['name'].value).toBeNull()
      })
    })

    describe('COPY', () => {
      it('should prepare copying a parameter - use data from other parameter', () => {
        const p: Parameter = { ...parameterBase, value: 'text' }
        component.changeMode = 'COPY'
        component.parameter = p

        component.ngOnChanges()

        expect(apiServiceSpy.getParameterById).not.toHaveBeenCalled()
        expect(component.formGroup.enabled).toBeTrue()
        expect(component.formGroup.controls['name'].value).toBe(p.name)
      })
    })
  })

  describe('onSave - CREATE', () => {
    beforeEach(() => {
      component.visible = true
      component.changeMode = 'CREATE'
      // component.parameter = { ...parameterBase, id: undefined }
      component.parameter = undefined

      component.ngOnChanges()
      // manipulate user settings
      component.formGroup.controls['productName'].setValue('product')
      component.formGroup.controls['applicationId'].setValue('app')
      component.formGroup.controls['name'].setValue('parameterName')
    })

    it('should create a STRING parameter - valid', () => {
      apiServiceSpy.createParameter.and.returnValue(of({}))
      spyOn(component.visibleChange, 'emit')

      component.formGroup.controls['value'].setValue('text')
      component.formGroup.controls['valueType'].setValue('STRING')

      expect(component.formGroup.valid).toBeTrue()
      component.onSave()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.MESSAGE.OK' })
      expect(component.visibleChange.emit).toHaveBeenCalledWith(true)
    })

    it('should create a BOOLEAN parameter - valid true', () => {
      apiServiceSpy.createParameter.and.returnValue(of({}))

      // manipulate user settings
      component.formGroup.controls['valueBoolean'].setValue(true)
      component.formGroup.controls['valueType'].setValue('BOOLEAN')
      expect(component.formGroup.valid).toBeTrue()
      component.onSave()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.MESSAGE.OK' })
    })

    it('should create a BOOLEAN parameter - null == false', () => {
      apiServiceSpy.createParameter.and.returnValue(of({}))

      // manipulate user settings
      component.formGroup.controls['valueType'].setValue('BOOLEAN')
      expect(component.formGroup.valid).toBeTrue()
      component.onSave()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.MESSAGE.OK' })
    })

    it('should create a NUMBER parameter - valid number', () => {
      // manipulate user settings
      component.formGroup.controls['value'].setValue(12345)
      component.formGroup.controls['valueType'].setValue('NUMBER')
      expect(component.formGroup.valid).toBeTrue()
      component.onSave()
    })

    it('should create a NUMBER parameter - invalid number', () => {
      // manipulate user settings
      component.formGroup.controls['valueType'].setValue('NUMBER')
      component.formGroup.controls['value'].setValue({})
      expect(component.formGroup.valid).toBeFalse()
      component.onSave()
    })

    it('should reject non-numeric strings for a NUMBER parameter', () => {
      component.formGroup.controls['valueType'].setValue('NUMBER')
      component.formGroup.controls['value'].setValue('abc')
      expect(component.formGroup.valid).toBeFalse()
    })

    it('should reject Infinity for a NUMBER parameter', () => {
      component.formGroup.controls['valueType'].setValue('NUMBER')
      component.formGroup.controls['value'].setValue(Infinity)
      expect(component.formGroup.valid).toBeFalse()
    })

    it('should accept numeric strings and exponents for a NUMBER parameter', () => {
      apiServiceSpy.createParameter.and.returnValue(of({}))
      component.formGroup.controls['valueType'].setValue('NUMBER')
      component.formGroup.controls['value'].setValue('1e5')
      expect(component.formGroup.valid).toBeTrue()
      component.onSave()
      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.MESSAGE.OK' })
    })

    it('should create a OBJECT parameter - valid object', () => {
      apiServiceSpy.createParameter.and.returnValue(of({}))

      // manipulate user settings
      const obj = JSON.stringify({})
      component.formGroup.controls['valueObject'].setValue(obj)
      component.formGroup.controls['valueType'].setValue('OBJECT')
      expect(component.formGroup.valid).toBeTrue()
      component.onSave()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.MESSAGE.OK' })
    })

    it('should display error if creation fails', () => {
      const errorResponse = { status: 400, statusText: 'Could not create ...' }
      apiServiceSpy.createParameter.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')

      // manipulate user settings
      component.formGroup.controls['value'].setValue('text')
      component.formGroup.controls['valueType'].setValue('STRING')
      expect(component.formGroup.valid).toBeTrue()
      component.onSave()

      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.MESSAGE.NOK' })
      expect(console.error).toHaveBeenCalledWith('createParameter', errorResponse)
    })
  })

  describe('onSave - COPY', () => {
    it('should create a parameter based on another', () => {
      const p: Parameter = { ...parameterBase, value: 'text' }
      apiServiceSpy.createParameter.and.returnValue(of({}))
      component.changeMode = 'COPY'
      component.parameter = p
      spyOn(component.visibleChange, 'emit')

      component.ngOnChanges()
      expect(component.formGroup.valid).toBeTrue()
      component.onSave()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.CREATE.MESSAGE.OK' })
      expect(component.visibleChange.emit).toHaveBeenCalledWith(true)
    })
  })

  describe('onSave - EDIT', () => {
    beforeEach(() => {
      const p: Parameter = { ...parameterBase, value: 'text' }
      apiServiceSpy.getParameterById.and.returnValue(of(p))
      component.changeMode = 'EDIT'
      component.parameter = p

      component.ngOnChanges()

      expect(component.formGroup.valid).toBeTrue()
    })

    it('should update a parameter - successful', () => {
      apiServiceSpy.updateParameter.and.returnValue(of({}))
      spyOn(component.visibleChange, 'emit')

      component.onSave()

      expect(msgServiceSpy.success).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.EDIT.MESSAGE.OK' })
      expect(component.visibleChange.emit).toHaveBeenCalledWith(true)
    })

    it('should display error if update fails', () => {
      const errorResponse = { status: 400, statusText: 'Could not update ...' }
      apiServiceSpy.updateParameter.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')

      component.onSave()

      expect(msgServiceSpy.error).toHaveBeenCalledWith({ summaryKey: 'ACTIONS.EDIT.MESSAGE.NOK' })
      expect(console.error).toHaveBeenCalledWith('updateParameter', errorResponse)
    })

    it('should display error if update fails due to unique constraint violation', () => {
      const errorResponse = {
        status: 400,
        statusText: 'Could not update ...',
        error: { errorCode: 'PERSIST_ENTITY_FAILED' }
      }
      apiServiceSpy.updateParameter.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')

      component.onSave()

      expect(msgServiceSpy.error).toHaveBeenCalledWith({
        summaryKey: 'ACTIONS.EDIT.MESSAGE.NOK',
        detailKey: 'VALIDATION.ERRORS.PERSIST_ENTITY_FAILED'
      })
      expect(console.error).toHaveBeenCalledWith('updateParameter', errorResponse)
    })

    it('should display error if update fails due to unique constraint violation', () => {
      apiServiceSpy.getParameterById.and.returnValue(of(parameterBase))
      const errorResponse = {
        status: 400,
        statusText: 'Could not update ...',
        error: { errorCode: 'ANY_OTHER_ERROR_KEY' }
      }
      apiServiceSpy.updateParameter.and.returnValue(throwError(() => errorResponse))
      spyOn(console, 'error')

      component.onSave()

      expect(msgServiceSpy.error).toHaveBeenCalledWith({
        summaryKey: 'ACTIONS.EDIT.MESSAGE.NOK',
        detailKey: errorResponse.error.errorCode
      })
      expect(console.error).toHaveBeenCalledWith('updateParameter', errorResponse)
    })
  })

  describe('Extra logging', () => {
    beforeEach(() => {
      component.visible = true
      const p: Parameter = { ...parameterBase, id: undefined, value: 'text' }
      component.parameter = p
    })

    it('should NOT log if form is not valide', () => {
      component.logErrors = false
      component.changeMode = 'CREATE'

      component.ngOnChanges()
      // manipulate user settings
      const obj = { hallo: 'test' }
      component.formGroup.controls['valueObject'].setValue(obj)
      component.formGroup.controls['valueType'].setValue('OBJECT')
      component.onSave()

      expect(component.formGroup.invalid).toBe(true)
    })

    it('should log if form is not valide', () => {
      component.logErrors = true
      component.changeMode = 'CREATE'
      spyOn(console, 'error')

      component.ngOnChanges()
      // manipulate user settings
      const obj = { hallo: 'test' }
      component.formGroup.controls['valueObject'].setValue(obj)
      component.formGroup.controls['valueType'].setValue('OBJECT')
      component.onSave()

      expect(console.error).toHaveBeenCalledWith('form error: ', 'valueObject', 'pattern')
    })
  })

  describe('value/valueObject status observables', () => {
    it('should emit value control status on valueStatus$', () => {
      let status: FormControlStatus | undefined
      component.valueStatus$.subscribe((s) => (status = s))

      component.formGroup.controls['valueType'].setValue('STRING')
      component.formGroup.controls['value'].setValue('some text')

      expect(status).toBe('VALID')
    })

    it('should emit valueObject control status on valueObjectStatus$', () => {
      let status: FormControlStatus | undefined
      component.valueObjectStatus$.subscribe((s) => (status = s))

      component.formGroup.controls['valueType'].setValue('OBJECT')
      component.formGroup.controls['valueObject'].setValue(JSON.stringify({}))

      expect(status).toBe('VALID')
    })

    it('should fallback to VALID when value control is missing', () => {
      component.formGroup = new FormGroup({})

      let status: FormControlStatus | undefined
      component['getStatusObservable']('value').subscribe((s) => (status = s))

      expect(status).toBe('VALID')
    })
  })

  describe('value type handling (pure validator + explicit enable/disable)', () => {
    it('TypeValidator should return null for a set value and an error object otherwise', () => {
      component.formGroup.controls['valueType'].setValue('STRING')
      expect(component.formGroup.controls['valueType'].errors).toBeNull()

      component.formGroup.controls['valueType'].setValue(null)
      expect(component.formGroup.controls['valueType'].errors).toEqual({ required: true })
    })

    it('TypeValidator should not mutate sibling controls', () => {
      // freshly constructed form: both value fields are enabled by default
      expect(component.formGroup.controls['value'].enabled).toBeTrue()
      expect(component.formGroup.controls['valueObject'].enabled).toBeTrue()

      // running the validator must not disable/enable anything by itself
      component.formGroup.controls['valueType'].setValue('STRING')
      component.formGroup.controls['valueType'].updateValueAndValidity()
      expect(component.formGroup.controls['value'].enabled).toBeTrue()
      expect(component.formGroup.controls['valueObject'].enabled).toBeTrue()
    })

    it('onValueTypeChange should enable/disable the value fields', () => {
      component.onValueTypeChange('STRING')
      expect(component.formGroup.controls['value'].enabled).toBeTrue()
      expect(component.formGroup.controls['valueObject'].enabled).toBeFalse()

      component.onValueTypeChange('OBJECT')
      expect(component.formGroup.controls['value'].enabled).toBeFalse()
      expect(component.formGroup.controls['valueObject'].enabled).toBeTrue()

      component.onValueTypeChange('BOOLEAN')
      expect(component.formGroup.controls['value'].enabled).toBeFalse()
      expect(component.formGroup.controls['valueObject'].enabled).toBeFalse()

      component.onValueTypeChange('UNKNOWN')
      expect(component.formGroup.controls['value'].enabled).toBeFalse()
      expect(component.formGroup.controls['valueObject'].enabled).toBeFalse()
    })

    it('prepareForm should apply value type field states for loaded data', () => {
      const p: Parameter = { ...parameterBase, value: { a: '1' } }
      apiServiceSpy.getParameterById.and.returnValue(of(p))
      component.changeMode = 'EDIT'
      component.parameter = p

      component.ngOnChanges()

      expect(component.formGroup.controls['valueType'].value).toBe('OBJECT')
      expect(component.formGroup.controls['valueObject'].enabled).toBeTrue()
    })
  })

  describe('getValue safety (no uncaught exceptions, no "null" strings)', () => {
    beforeEach(() => {
      component.visible = true
      component.changeMode = 'CREATE'
      component.parameter = undefined
      component.ngOnChanges()
      component.formGroup.controls['productName'].setValue('product')
      component.formGroup.controls['applicationId'].setValue('app')
      component.formGroup.controls['name'].setValue('parameterName')
    })

    it('should send null instead of the string "null" for an empty STRING value', () => {
      apiServiceSpy.createParameter.and.returnValue(of({}))
      component.formGroup.controls['valueType'].setValue('STRING')
      component.formGroup.controls['value'].setValue(null)
      component.onSave()

      expect(apiServiceSpy.createParameter).toHaveBeenCalledOnceWith({
        parameterCreate: jasmine.objectContaining({ value: null })
      })
    })

    it('should not throw and send null for an unparseable OBJECT value', () => {
      apiServiceSpy.createParameter.and.returnValue(of({}))
      component.formGroup.controls['valueType'].setValue('OBJECT')
      // bypass the JsonValidator to simulate a value that slipped through
      component.formGroup.controls['valueObject'].setValue('{invalid json')
      component.formGroup.controls['valueObject'].setErrors(null)

      expect(() => component.onSave()).not.toThrow()
      expect(apiServiceSpy.createParameter).toHaveBeenCalledOnceWith({
        parameterCreate: jasmine.objectContaining({ value: null })
      })
    })

    it('should send null for an empty OBJECT value', () => {
      apiServiceSpy.createParameter.and.returnValue(of({}))
      component.formGroup.controls['valueType'].setValue('OBJECT')
      component.formGroup.controls['valueObject'].setValue(null)
      component.onSave()

      expect(apiServiceSpy.createParameter).toHaveBeenCalledOnceWith({
        parameterCreate: jasmine.objectContaining({ value: null })
      })
    })
  })

  /*
   * UI ACTIONS
   */
  describe('Extra UI actions', () => {
    describe('Closing dialog', () => {
      it('should close the dialog if user triggers hiding', () => {
        spyOn(component.visibleChange, 'emit')
        component.onDialogHide()

        expect(component.visibleChange.emit).toHaveBeenCalledWith(false)
      })
    })

    describe('onChangeProductName', () => {
      it('should reject update appOptions if no product name is provided', () => {
        component.onChangeProductName(undefined)

        expect(component.appOptions).toEqual([])
      })

      it('should update appOptions based on the product name', () => {
        component.allProducts = allProducts
        component.onChangeProductName(allProducts[0].name)

        expect(component.appOptions).toEqual(appOptionsP1)
        expect(component.formGroup.controls['applicationId'].value).toBeNull()
      })

      it('should clear appOptions if productName does not match', () => {
        component.allProducts = allProducts
        component.onChangeProductName('unknown')

        expect(component.appOptions).toEqual([])
        expect(component.formGroup.controls['applicationId'].value).toBeNull()
      })
    })
  })

  describe('Value trimming', () => {
    // NOTE: this block uses its OWN fixture (not the shared one) because the shared
    // fixture renders the component once with visible=false; the @if(visible && parameter)
    // block then never re-renders when the inputs are set later. Inputs must be set
    // BEFORE the first detectChanges() for the dialog content to render.
    let trimFixture: ComponentFixture<ParameterDetailComponent>
    let trimComponent: ParameterDetailComponent

    beforeEach(() => {
      trimFixture = TestBed.createComponent(ParameterDetailComponent)
      trimComponent = trimFixture.componentInstance
      trimComponent.visible = true
      trimComponent.allProducts = allProducts
      trimComponent.changeMode = 'CREATE' // keeps all inputs enabled
      trimComponent.parameter = { ...parameterBase }
      trimComponent.ngOnChanges()
      trimComponent.activeTab = '1' // VALUE tab renders the value textarea
      trimFixture.detectChanges()
    })

    it('should NOT trim while typing - internal whitespaces are kept', () => {
      const textareaElement = trimFixture.debugElement.query(By.css('textarea#pam_detail_form_value'))
      textareaElement.nativeElement.value = '  a sentence with whitespaces  '
      textareaElement.nativeElement.dispatchEvent(new Event('input'))
      trimFixture.detectChanges()

      expect(trimComponent.formGroup?.get('value')?.value).toBe('  a sentence with whitespaces  ')
      expect(textareaElement.nativeElement.value).toBe('  a sentence with whitespaces  ')
    })

    it('should trim leading/trailing whitespace on blur only', () => {
      const textareaElement = trimFixture.debugElement.query(By.css('textarea#pam_detail_form_value'))
      textareaElement.nativeElement.value = '  trimmed text  '
      textareaElement.nativeElement.dispatchEvent(new Event('input'))
      textareaElement.nativeElement.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
      trimFixture.detectChanges()
      expect(trimComponent.formGroup?.get('value')?.value).toBe('trimmed text')
      expect(textareaElement.nativeElement.value).toBe('trimmed text')
    })

    it('should leave already trimmed input untouched on blur', () => {
      const textareaElement = trimFixture.debugElement.query(By.css('textarea#pam_detail_form_value'))
      textareaElement.nativeElement.value = 'test'
      textareaElement.nativeElement.dispatchEvent(new Event('input'))
      textareaElement.nativeElement.dispatchEvent(new FocusEvent('blur'))
      trimFixture.detectChanges()

      expect(trimComponent.formGroup?.get('value')?.value).toBe('test')
    })

    it('should trim the description input on blur', () => {
      trimComponent.activeTab = '0' // PROPS tab renders the description textarea
      trimFixture.detectChanges()
      const descriptionElement = trimFixture.debugElement.query(By.css('textarea#pam_detail_form_description'))
      descriptionElement.nativeElement.value = '  a description  '
      descriptionElement.nativeElement.dispatchEvent(new Event('input'))
      descriptionElement.nativeElement.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
      trimFixture.detectChanges()

      expect(trimComponent.formGroup?.get('description')?.value).toBe('a description')
      expect(descriptionElement.nativeElement.value).toBe('a description')
    })
  })
})

/* The trim behavior is scoped to a directive; verify it does NOT patch global prototypes */
@Component({
  template: `<input type="text" [(ngModel)]="value" />`,
  imports: [FormsModule]
})
class TestComponent {
  value: any = ''
}
describe('Global DefaultValueAccessor is NOT modified', () => {
  let component: TestComponent
  let fixture: ComponentFixture<TestComponent>
  let inputElement: HTMLInputElement

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [],
      imports: [TestComponent, FormsModule]
    }).compileComponents()

    fixture = TestBed.createComponent(TestComponent)
    component = fixture.componentInstance
    fixture.detectChanges()

    inputElement = fixture.nativeElement.querySelector('input')
  })

  it('should keep whitespace for inputs outside of the trim directive', () => {
    inputElement.value = '  test  '
    inputElement.dispatchEvent(new Event('input'))
    fixture.detectChanges()

    expect(component.value).toBe('  test  ')
  })
})
