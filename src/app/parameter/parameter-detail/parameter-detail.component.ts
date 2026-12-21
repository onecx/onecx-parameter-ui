import { AsyncPipe, DatePipe } from '@angular/common'
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  Output
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import {
  AbstractControl,
  FormControl,
  FormGroup,
  FormControlStatus,
  Validators,
  ValidatorFn,
  ReactiveFormsModule
} from '@angular/forms'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { finalize, map, Observable, of } from 'rxjs'

import { SelectItem } from 'primeng/api'
import { BadgeModule } from 'primeng/badge'
import { CheckboxModule } from 'primeng/checkbox'
import { SelectButtonModule } from 'primeng/selectbutton'
import { TabsModule } from 'primeng/tabs'
import { InputTextModule } from 'primeng/inputtext'
import { FloatLabelModule } from 'primeng/floatlabel'
import { TooltipModule } from 'primeng/tooltip'
import { ButtonModule } from 'primeng/button'
import { SelectModule } from 'primeng/select'
import { MessageModule } from 'primeng/message'
import { DialogModule } from 'primeng/dialog'
import { TextareaModule } from 'primeng/textarea'

import { PortalMessageService } from '@onecx/angular-integration-interface'

import { Parameter, ParametersAPIService, ParameterCreate, ParameterUpdate } from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'
import { ChangeMode, ExtendedProduct } from '../parameter-search/parameter-search.component'
import { TrimWhitespaceDirective } from 'src/app/shared/trim-whitespace.directive'

type ErrorMessageType = { summaryKey: string; detailKey?: string }

// validators must be pure and return null (valid) or an error object -
// the side effect of enabling/disabling the value fields is done in onValueTypeChange()
export function TypeValidator(): ValidatorFn {
  return (control: AbstractControl): { [key: string]: any } | null => {
    if (!control.parent) return { required: true }
    if (!control.value) return { required: true }
    return null
  }
}

// used to validate the value against type NUMBER
export function ValueValidator(): ValidatorFn {
  return (control: AbstractControl): any => {
    if (!control.parent || !control.value) return null

    // get the selected parameter type from form
    const typeControl = control.parent.get('valueType')
    if (!typeControl?.value) return null

    let isValid = true
    if (['NUMBER', 'STRING'].includes(typeControl.value)) {
      const val = control.value
      if (val !== undefined && val !== null && ['NUMBER'].includes(typeControl.value)) {
        const flo: any = val * Math.PI // calculate a float number
        isValid = !Number.isNaN(Number.parseFloat(flo))
      }
    }
    return isValid ? null : { pattern: true }
  }
}

export function JsonValidator(): ValidatorFn {
  return (control: AbstractControl): { [key: string]: any } | null => {
    if (!control.value) return null
    let isValid = true
    let ex: any // sonar
    const value = control.value as string
    if (value && value !== '' && value !== '{}')
      try {
        // control.value is a JavaScript object but in JSON syntax!
        JSON.parse(value) // is JSON?
      } catch (e: any) {
        ex = e.toString() // get first line with message, exclude stacktrace
        isValid = false
      }
    return isValid ? null : { pattern: true, error: ex }
  }
}

@Component({
  selector: 'app-parameter-detail',
  imports: [
    AsyncPipe,
    BadgeModule,
    ButtonModule,
    CheckboxModule,
    DatePipe,
    DialogModule,
    FloatLabelModule,
    InputTextModule,
    MessageModule,
    ReactiveFormsModule,
    SelectButtonModule,
    SelectModule,
    TabsModule,
    TextareaModule,
    TooltipModule,
    TranslateModule,
    // components
    TrimWhitespaceDirective
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './parameter-detail.component.html',
  styleUrls: ['./parameter-detail.component.scss']
})
export class ParameterDetailComponent implements OnChanges {
  @Input() public changeMode: ChangeMode = 'CREATE'
  @Input() public parameter: Parameter | undefined = undefined
  @Input() public allProducts: ExtendedProduct[] = []
  @Input() public dateFormat = 'medium'
  @Input() public visible = false
  @Output() public visibleChange = new EventEmitter<boolean>()

  // dialog
  private readonly parameterApi = inject(ParametersAPIService)
  private readonly translate = inject(TranslateService)
  private readonly msgService = inject(PortalMessageService)
  private readonly destroyRef = inject(DestroyRef)

  public loading = false
  public exceptionKey: string | undefined = undefined
  public logErrors = false
  public activeTab: string = '0'
  public valueTypeOptions: SelectItem[] = [
    { label: 'VALUE_TYPE.BOOLEAN', value: 'BOOLEAN' },
    { label: 'VALUE_TYPE.NUMBER', value: 'NUMBER' },
    { label: 'VALUE_TYPE.STRING', value: 'STRING' },
    { label: 'VALUE_TYPE.OBJECT', value: 'OBJECT' }
  ]
  // form
  public formGroup: FormGroup = new FormGroup({
    modificationCount: new FormControl(0),
    productName: new FormControl(null, [Validators.required]),
    applicationId: new FormControl(null, [Validators.required]),
    name: new FormControl(null, [Validators.required, Validators.minLength(2), Validators.maxLength(255)]),
    displayName: new FormControl(null, [Validators.maxLength(255)]),
    description: new FormControl(null, [Validators.maxLength(255)]),
    importValue: new FormControl(null),
    importValueType: new FormControl(null),
    importValueBoolean: new FormControl(false),
    valueBoolean: new FormControl(false),
    value: new FormControl(null, {
      validators: Validators.compose([ValueValidator(), Validators.maxLength(5000)])
    }),
    valueObject: new FormControl(null, {
      validators: Validators.compose([JsonValidator(), Validators.maxLength(5000)])
    }),
    valueType: new FormControl(this.valueTypeOptions[2], {
      validators: Validators.compose([TypeValidator()])
    })
  })
  public readonly valueStatus$: Observable<FormControlStatus> = this.getStatusObservable('value')
  public readonly valueObjectStatus$: Observable<FormControlStatus> = this.getStatusObservable('valueObject')
  public valueObjectError$: Observable<any> = of()

  private getStatusObservable(controlName: string): Observable<FormControlStatus> {
    const control = this.formGroup.get(controlName)
    return control ? control.statusChanges.pipe(map((s) => s)) : of('VALID')
  }
  // value lists
  public productOptions: SelectItem[] = []
  public appOptions: SelectItem[] = []

  public ngOnChanges() {
    this.activeTab = '0'
    if (!this.visible) return
    this.exceptionKey = undefined
    // matching mode and given data?
    if (['EDIT', 'VIEW'].includes(this.changeMode) && this.parameter?.id) this.getData(this.parameter.id)
    else if (['COPY'].includes(this.changeMode)) this.prepareForm(this.parameter)
    else if (['CREATE'].includes(this.changeMode)) this.prepareForm()
    // update dropdown lists
    this.productOptions = this.allProducts.map((p) => ({ label: p.displayName, value: p.name }))
  }

  private prepareForm(data?: Parameter): void {
    this.formGroup.reset()
    if (data) {
      this.onChangeProductName(data?.productName)
      this.formGroup.patchValue(data) // fill what exist
      // clear value field if special type
      if (['boolean', 'object'].includes(typeof data.value)) this.formGroup.controls['value'].setValue(null)
      // set type and value in form fields
      this.setFormTypeAndValue(data.value, 'valueType', 'valueBoolean', 'valueObject')
      this.setFormTypeAndValue(data.importValue, 'importValueType', 'importValueBoolean', 'importValue')
    }
    // enable/disable value fields according to the (possibly reset) value type
    this.onValueTypeChange(this.formGroup.controls['valueType'].value)
    switch (this.changeMode) {
      case 'COPY':
        this.formGroup.enable()
        break
      case 'CREATE':
        this.formGroup.enable()
        this.formGroup.controls['valueType'].patchValue(this.valueTypeOptions[2].value)
        break
      case 'EDIT':
        this.formGroup.enable()
        // exclude fields from change and validation
        this.formGroup.controls['productName'].disable()
        this.formGroup.controls['applicationId'].disable()
        this.formGroup.controls['name'].disable()
        this.formGroup.controls['importValue'].disable()
        this.formGroup.controls['importValueType'].disable()
        this.formGroup.controls['importValueBoolean'].disable()
        break
      case 'VIEW':
        this.formGroup.disable()
        break
    }
  }

  /**
   * Enable/disable the value fields depending on the selected value type.
   * Disabled controls are excluded from validation and from the payload.
   * Called from the template when the value type select button changes.
   */
  public onValueTypeChange(type: string | null): void {
    const valueControl = this.formGroup.controls['value']
    const valueObjectControl = this.formGroup.controls['valueObject']
    switch (type) {
      case 'NUMBER':
      case 'STRING':
        valueObjectControl.disable()
        valueControl.enable()
        valueControl.updateValueAndValidity()
        break
      case 'OBJECT':
        valueObjectControl.enable()
        valueObjectControl.updateValueAndValidity() // force value & form validation
        valueControl.disable()
        break
      case 'BOOLEAN':
      default:
        valueObjectControl.disable()
        valueControl.disable()
        break
    }
  }

  // find out value type and fill special form fields
  private setFormTypeAndValue(val: any, typeField: string, booleanField: string, objectField: string): void {
    const type = val !== undefined && val !== null ? typeof val : 'unknown'
    this.formGroup.controls[typeField].setValue(type.toUpperCase())
    if (type === 'boolean') this.formGroup.controls[booleanField].setValue(val)
    if (type === 'object' && val) {
      this.formGroup.controls[objectField].setValue(JSON.stringify(val, undefined, 2))
    }
  }

  /**
   * GET data from service
   */
  private getData(id: string): void {
    this.loading = true
    this.exceptionKey = undefined
    this.parameterApi
      .getParameterById({ id: id })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => (this.loading = false))
      )
      .subscribe({
        next: (data) => {
          this.parameter = data
          this.prepareForm(data)
        },
        error: (err) => {
          this.formGroup.reset()
          this.formGroup.disable()
          this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.PARAMETER'
          this.msgService.error({ summaryKey: this.exceptionKey })
          console.error('getParameterById', err)
        }
      })
  }

  /****************************************************************************
   *  UI Events
   */
  public onDialogHide(changed?: boolean) {
    this.visibleChange.emit(changed ?? false)
    this.formGroup.reset()
  }

  // load appId dropdown with app ids from product
  public onChangeProductName(name: string | undefined) {
    this.appOptions = []
    this.formGroup.controls['applicationId'].setValue(null)
    if (!name) return
    this.allProducts
      .filter((p) => p.name === name)
      .forEach((p) => {
        p.applications?.forEach((app) => {
          this.appOptions.push({ label: app.appName, value: app.appId })
        })
      })
    this.appOptions.sort(Utils.dropDownSortItemsByLabel)
  }

  /**
   * SAVING => create or update
   */
  public onSave(): void {
    if (this.formGroup.valid) {
      // prepare parameter value from special form fields
      if (this.changeMode === 'EDIT' && this.parameter?.id) {
        const param: ParameterUpdate = {
          modificationCount: this.parameter.modificationCount,
          displayName: this.formGroup.controls['displayName'].value,
          description: this.formGroup.controls['description'].value,
          value: this.getValue(['valueType', 'value', 'valueBoolean', 'valueObject'])
        }
        this.parameterApi
          .updateParameter({ id: this.parameter?.id, parameterUpdate: param })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.msgService.success({ summaryKey: 'ACTIONS.EDIT.MESSAGE.OK' })
              this.onDialogHide(true)
            },
            error: (err) => {
              this.createErrorMessage(err)
              console.error('updateParameter', err)
            }
          })
      }
      if (['COPY', 'CREATE'].includes(this.changeMode)) {
        const param: ParameterCreate = {
          name: this.formGroup.controls['name'].value,
          displayName: this.formGroup.controls['displayName'].value,
          description: this.formGroup.controls['description'].value,
          productName: this.formGroup.controls['productName'].value,
          applicationId: this.formGroup.controls['applicationId'].value,
          value: this.getValue(['valueType', 'value', 'valueBoolean', 'valueObject'])
        }
        this.parameterApi
          .createParameter({ parameterCreate: param })
          .pipe(takeUntilDestroyed(this.destroyRef))
          .subscribe({
            next: () => {
              this.msgService.success({ summaryKey: 'ACTIONS.CREATE.MESSAGE.OK' })
              this.onDialogHide(true)
            },
            error: (err) => {
              this.createErrorMessage(err)
              console.error('createParameter', err)
            }
          })
      }
    } else this.logFormErrors()
  }

  private getValue(field: string[]): any {
    let val: any
    switch (this.formGroup.controls[field[0]].value) {
      case 'BOOLEAN':
        val = this.formGroup.controls[field[2]].value
        if (!val) val = false
        break
      case 'NUMBER':
        val = this.formGroup.controls[field[1]].value * 1
        break
      case 'OBJECT': {
        // the control is validated by JsonValidator, but be defensive:
        // a parse failure must not break the save with an uncaught exception
        const raw = this.formGroup.controls[field[3]].value
        if (raw === null || raw === undefined || raw === '') {
          val = null
        } else {
          try {
            val = JSON.parse(raw)
          } catch {
            val = null
          }
        }
        break
      }
      default: {
        const raw = this.formGroup.controls[field[1]].value
        // null/undefined must not become the string "null"/"undefined"
        val = raw === null || raw === undefined ? null : raw + ''
        break
      }
    }
    return val
  }

  private createErrorMessage(err: any) {
    let errMsg: ErrorMessageType = { summaryKey: 'ACTIONS.' + this.changeMode + '.MESSAGE.NOK' }
    if (err?.error?.errorCode)
      errMsg = {
        ...errMsg,
        detailKey:
          err?.error?.errorCode === 'PERSIST_ENTITY_FAILED'
            ? 'VALIDATION.ERRORS.PERSIST_ENTITY_FAILED'
            : err.error.errorCode
      }
    this.msgService.error(errMsg)
  }

  private logFormErrors(): void {
    if (!this.logErrors) return
    Object.keys(this.formGroup.controls).forEach((key) => {
      const ctrlItem = this.formGroup.get(key)
      if (ctrlItem?.errors) {
        Object.keys(ctrlItem.errors).forEach((error) => {
          console.error('form error: ', key, error)
          ctrlItem.markAsTouched()
        })
      }
    })
  }
}
