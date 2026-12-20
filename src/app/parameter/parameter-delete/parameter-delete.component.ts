import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, inject, Input, Output } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { AutoFocus } from 'primeng/autofocus'
import { ButtonModule } from 'primeng/button'
import { DialogModule } from 'primeng/dialog'
import { FloatLabelModule } from 'primeng/floatlabel'
import { TooltipModule } from 'primeng/tooltip'

import { PortalMessageService } from '@onecx/angular-integration-interface'

import { Parameter, ParametersAPIService } from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'

@Component({
  selector: 'app-parameter-delete',
  imports: [AutoFocus, ButtonModule, DialogModule, FloatLabelModule, TooltipModule, TranslateModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './parameter-delete.component.html'
})
export class ParameterDeleteComponent {
  @Input() parameter: Parameter | undefined
  @Input() productDisplayName: string | undefined
  @Input() appDisplayName: string | undefined
  @Input() visible = false
  @Output() visibleChange = new EventEmitter<boolean>()

  private readonly parameterApi = inject(ParametersAPIService)
  private readonly msgService = inject(PortalMessageService)
  private readonly translate = inject(TranslateService)
  private readonly destroyRef = inject(DestroyRef)

  /**
   * DELETE
   */
  public onDeleteParameter(parameter: Parameter | undefined): void {
    if (parameter?.id)
      this.parameterApi
        .deleteParameter({ id: parameter.id })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: () => {
            this.visibleChange.emit(true)
            this.msgService.success({ summaryKey: 'ACTIONS.DELETE.MESSAGE.OK' })
          },
          error: (err) => {
            console.error('deleteParameter', err)
            // err.error may be null/undefined (proxy errors, network errors) - never access it unguarded
            const detailKey =
              typeof err?.error?.message === 'string' && err.error.message
                ? err.error.message
                : 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err?.status) + '.PARAMETER'
            this.msgService.error({ summaryKey: 'ACTIONS.DELETE.MESSAGE.NOK', detailKey })
          }
        })
  }
}
