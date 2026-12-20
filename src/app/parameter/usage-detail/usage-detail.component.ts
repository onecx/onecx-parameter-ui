import { AsyncPipe } from '@angular/common'
import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, inject, Input, Output } from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { catchError, finalize, map, Observable, of } from 'rxjs'
import { TooltipModule } from 'primeng/tooltip'
import { ButtonModule } from 'primeng/button'
import { DialogModule } from 'primeng/dialog'

import { HistoriesAPIService, HistoryCriteria, HistoryPageResult, Parameter } from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'

import { UsageDetailCriteriaComponent } from './usage-detail-criteria/usage-detail-criteria.component'
import { UsageDetailListComponent } from './usage-detail-list/usage-detail-list.component'
import { ExtendedHistory } from '../usage-search/usage-search.component'

@Component({
  selector: 'app-usage-detail',
  imports: [
    AsyncPipe,
    ButtonModule,
    DialogModule,
    TooltipModule,
    TranslateModule,
    // components
    UsageDetailCriteriaComponent,
    UsageDetailListComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './usage-detail.component.html',
  styleUrls: ['./usage-detail.component.scss']
})
export class UsageDetailComponent {
  @Input() public history: ExtendedHistory | undefined
  @Input() public parameter: Parameter | undefined
  @Input() public dateFormat: string | undefined = undefined
  @Input() public visible = false
  @Output() public visibleChange = new EventEmitter<boolean>()

  private readonly translate = inject(TranslateService)
  private readonly historyApiService = inject(HistoriesAPIService)
  private readonly destroyRef = inject(DestroyRef)

  // dialog
  public loading = false
  public exceptionKey: string | undefined = undefined
  // data
  public data$: Observable<ExtendedHistory[]> = of([])

  /****************************************************************************
   *  SEARCH usage data
   */
  public onSearch(criteria: HistoryCriteria): void {
    if (!criteria.name || !criteria.productName || !criteria.applicationId) {
      return
    }
    this.loading = true
    this.data$ = this.historyApiService.getAllHistory({ historyCriteria: criteria }).pipe(
      map((data: HistoryPageResult) => {
        if (!data.stream) return [] as ExtendedHistory[]
        return data.stream.map(
          (h) =>
            ({
              ...h,
              valueType: Utils.displayValueType(h.usedValue),
              defaultValueType: Utils.displayValueType(h.defaultValue),
              displayDefaultValue: Utils.displayValue(h.defaultValue),
              displayUsedValue: Utils.displayValue(h.usedValue),
              isEqual: Utils.displayEqualityState(h.usedValue, h.defaultValue)
            }) as ExtendedHistory
        )
      }),
      catchError((err): Observable<ExtendedHistory[]> => {
        this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.USAGE'
        console.error('getAllHistory', err)
        return of([])
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => (this.loading = false))
    )
  }
}
