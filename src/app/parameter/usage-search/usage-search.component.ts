import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  EventEmitter,
  inject,
  OnInit
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { AsyncPipe, DatePipe } from '@angular/common'
import { Router, ActivatedRoute } from '@angular/router'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { BehaviorSubject, catchError, combineLatest, finalize, map, tap, Observable, of, ReplaySubject } from 'rxjs'

import { ButtonModule } from 'primeng/button'
import { FloatLabelModule } from 'primeng/floatlabel'
import { InputGroupAddonModule } from 'primeng/inputgroupaddon'
import { InputGroupModule } from 'primeng/inputgroup'
import { InputTextModule } from 'primeng/inputtext'
import { MessageModule } from 'primeng/message'
import { RippleModule } from 'primeng/ripple'
import { TooltipModule } from 'primeng/tooltip'

import {
  AngularAcceleratorModule,
  Action,
  ColumnType,
  DataSortDirection,
  DataTableColumn,
  Filter,
  Sort
} from '@onecx/angular-accelerator'
import { PortalMessageService, UserService } from '@onecx/angular-integration-interface'
import { SlotService } from '@onecx/angular-remote-components'
import { PortalPageComponent } from '@onecx/angular-utils'

import {
  History,
  HistoriesAPIService,
  HistoryPageResult,
  ParameterSearchCriteria,
  Product,
  Parameter
} from 'src/app/shared/generated'
import { Utils } from 'src/app/shared/utils'
import { ParameterCriteriaComponent } from '../parameter-criteria/parameter-criteria.component'
import { ParameterDetailComponent } from '../parameter-detail/parameter-detail.component'

import { UsageDetailComponent } from '../usage-detail/usage-detail.component'

export type ChangeMode = 'VIEW' | 'COPY' | 'CREATE' | 'EDIT'
export type ExtendedHistory = History & {
  valueType: string
  defaultValueType: string
  displayUsedValue: string
  displayDefaultValue: string
  isEqual: string
}
export type UsageTableRow = ExtendedHistory & {
  imagePath: string
  [columnId: string]: unknown
}
export type ExtendedProduct = {
  name: string
  displayName: string
  applications: Array<ApplicationAbstract>
  undeployed?: boolean
}
type AllMetaData = {
  allProducts: ExtendedProduct[]
  usedProducts: ExtendedProduct[]
}
// DATA structures of product store response
export type ApplicationAbstract = {
  appName?: string
  appId?: string
  undeployed?: boolean
  deprecated?: boolean
}
export type ProductAbstract = {
  id?: string
  name: string
  version?: string
  description?: string
  imageUrl?: string
  displayName?: string
  classifications?: Array<string>
  undeployed?: boolean
  provider?: string
  applications?: Array<ApplicationAbstract>
}

@Component({
  selector: 'app-usage-search',
  imports: [
    AngularAcceleratorModule,
    AsyncPipe,
    ButtonModule,
    DatePipe,
    FloatLabelModule,
    InputGroupAddonModule,
    InputGroupModule,
    InputTextModule,
    MessageModule,
    RippleModule,
    TooltipModule,
    TranslateModule,
    // components
    ParameterCriteriaComponent,
    ParameterDetailComponent,
    PortalPageComponent,
    UsageDetailComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './usage-search.component.html',
  styleUrls: ['./usage-search.component.scss']
})
export class UsageSearchComponent implements OnInit {
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly user = inject(UserService)
  private readonly slotService = inject(SlotService)
  private readonly translate = inject(TranslateService)
  private readonly msgService = inject(PortalMessageService)
  private readonly historyApi = inject(HistoriesAPIService)
  private readonly cdr = inject(ChangeDetectorRef)
  private readonly destroyRef = inject(DestroyRef)

  // dialog
  public loading = false
  public exceptionKey: string | undefined = undefined
  public exceptionKeyMeta: string | undefined = undefined
  public changeMode: ChangeMode = 'VIEW'
  public dateFormat: string = this.user.lang$.getValue() === 'de' ? 'dd.MM.yyyy HH:mm:ss' : 'M/d/yy, hh:mm:ss a'
  public refreshUsedProducts = false
  public displayDetailDialog = false
  public displayUsageDialog = false
  public actions: Action[] = []
  public sortByDisplayName = Utils.sortByDisplayName

  public interactiveColumns: DataTableColumn[] = []
  public displayedColumnKeys: string[] = []
  public interactiveRows: UsageTableRow[] = []
  private allRows: UsageTableRow[] = []
  public filterText = ''
  public sortField = 'start'
  public sortDirection: DataSortDirection = DataSortDirection.NONE
  public tableFilters: Filter[] = []

  // data
  public criteria: ParameterSearchCriteria = {}
  public metaData$!: Observable<AllMetaData>
  public usedProducts$ = new ReplaySubject<Product[]>(1) // getting data from bff endpoint
  public itemId: string | undefined // used on detail
  public item4DetailP: Parameter | undefined
  public item4Detail: ExtendedHistory | undefined
  public item4Delete: History | undefined // used on deletion
  // slot configuration: get product infos via remote component
  public slotName = 'onecx-product-data'
  public isComponentDefined$: Observable<boolean> = this.slotService.isSomeComponentDefinedForSlot(this.slotName)
  public productData$ = new BehaviorSubject<ProductAbstract[] | undefined>(undefined) // product data
  public slotEmitter = new EventEmitter<ProductAbstract[]>()

  public columns: DataTableColumn[] = [
    {
      id: 'name',
      nameKey: 'PARAMETER.COMBINED_NAME',
      tooltipKey: 'PARAMETER.TOOLTIPS.COMBINED_NAME',
      columnType: ColumnType.STRING,
      sortable: true
    },
    {
      id: 'displayUsedValue',
      nameKey: 'USAGE.USED_VALUE',
      tooltipKey: 'USAGE.TOOLTIPS.USED_VALUE',
      columnType: ColumnType.STRING
    },
    {
      id: 'displayDefaultValue',
      nameKey: 'USAGE.DEFAULT_VALUE',
      tooltipKey: 'USAGE.TOOLTIPS.DEFAULT_VALUE',
      columnType: ColumnType.STRING
    },
    {
      id: 'valueType',
      nameKey: 'PARAMETER.VALUE.TYPE',
      tooltipKey: 'PARAMETER.TOOLTIPS.VALUE.TYPE',
      columnType: ColumnType.STRING
    },
    {
      id: 'equal',
      nameKey: 'USAGE.EQUAL',
      tooltipKey: 'USAGE.TOOLTIPS.EQUAL',
      columnType: ColumnType.STRING
    },
    {
      id: 'start',
      nameKey: 'USAGE.START',
      tooltipKey: 'USAGE.TOOLTIPS.START',
      columnType: ColumnType.DATE,
      sortable: true
    },
    {
      id: 'duration',
      nameKey: 'USAGE.DURATION',
      tooltipKey: 'USAGE.TOOLTIPS.DURATION',
      columnType: ColumnType.STRING
    },
    {
      id: 'count',
      nameKey: 'USAGE.COUNT',
      tooltipKey: 'USAGE.TOOLTIPS.COUNT',
      columnType: ColumnType.STRING
    },
    {
      id: 'applicationName',
      nameKey: 'PARAMETER.APP_NAME',
      tooltipKey: 'PARAMETER.TOOLTIPS.APP_NAME',
      columnType: ColumnType.STRING,
      sortable: true
    },
    {
      id: 'instanceId',
      nameKey: 'USAGE.INSTANCE_ID',
      tooltipKey: 'USAGE.TOOLTIPS.INSTANCE_ID',
      columnType: ColumnType.STRING,
      sortable: true
    }
  ]

  public ngOnInit(): void {
    this.syncInteractiveColumns()
    this.slotEmitter.subscribe(this.productData$)
    this.onReload()
    this.getMetaData()
    this.preparePageActions()
  }

  private onReload(): void {
    this.getUsedProducts()
    const restored = this.restoreStateFromQueryParams()
    if (!restored) this.onSearch({}, true)
  }

  /****************************************************************************
   * GET DATA
   */
  // get used products (used === assigned to data)
  private getUsedProducts() {
    this.historyApi
      .getAllHistoryProducts()
      .pipe(
        catchError((err): Observable<Product[]> => {
          this.exceptionKeyMeta = 'EXCEPTIONS.HTTP_STATUS_' + err.status + '.PRODUCTS'
          console.error('getAllHistoryProducts', err)
          return of([])
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((v) => this.usedProducts$.next(v))
  }

  // combine used products with product data from product store
  private getMetaData() {
    this.exceptionKeyMeta = undefined
    // combine all product data and used products to one meta data structure
    this.metaData$ = combineLatest([this.productData$, this.usedProducts$]).pipe(
      map(([aP, uP]: [ProductAbstract[] | undefined, Product[]]) => {
        return this.combineProducts(
          this.convertProductAbstract2ExtendedProduct(aP),
          this.convertProduct2ExtendedProduct(uP)
        )
      })
    )
  }
  /****************************************************************************
   * HELPER
   */
  // map:  ProductAbstract[] => ExtendedProduct[]
  private convertProductAbstract2ExtendedProduct(aP: ProductAbstract[] | undefined): ExtendedProduct[] {
    const aps: ExtendedProduct[] = []
    if (aP && aP.length > 0) {
      aP.forEach((p) =>
        aps.push({
          name: p.name,
          displayName: p.displayName ?? p.name,
          undeployed: p.undeployed,
          applications: p.applications ?? []
        })
      )
      aps.sort(this.sortByDisplayName)
    }
    return aps
  }
  // map:  Product[] => ExtendedProduct[]
  private convertProduct2ExtendedProduct(uP: Product[]): ExtendedProduct[] {
    const ups: ExtendedProduct[] = []
    uP.forEach((p) => {
      const apps: ApplicationAbstract[] = []
      p.applications?.forEach((s) => {
        apps.push({ appName: s, appId: s } as ApplicationAbstract)
      })
      ups.push({ name: p.productName, displayName: p.productName, applications: apps } as ExtendedProduct)
    })
    ups.sort(this.sortByDisplayName)
    return ups
  }

  private combineProducts(aP: ExtendedProduct[], uP: ExtendedProduct[]): AllMetaData {
    // convert/enrich used products if product data are available
    if (aP && uP && uP.length > 0) {
      uP.forEach((p) => {
        const pi = aP.find((ap) => ap.name === p.name) // get product data
        if (pi) {
          p.displayName = pi.displayName!
          p.undeployed = pi.undeployed
          // collect apps: only used
          const uApps: ApplicationAbstract[] = []
          p.applications?.forEach((papp) => {
            // app still exists?
            const app = pi.applications?.find((app) => app.appId === papp.appId)
            if (app) uApps.push(app)
          })
          p.applications = uApps
        }
      })
      uP.sort(this.sortByDisplayName)
    }
    // if service is not running or product data are not yet available
    if (aP.length === 0) aP = uP
    return { allProducts: aP, usedProducts: [...uP] } // meta data
  }

  /****************************************************************************
   *  SEARCH data
   */
  public onSearch(criteria: ParameterSearchCriteria, reuseCriteria = false): void {
    this.loading = true
    this.exceptionKey = undefined
    if (!reuseCriteria) this.criteria = { ...criteria }
    this.updateSearchParamsFromState()
    this.historyApi
      .getAllHistoryLatest({ historyCriteria: { ...this.criteria } })
      .pipe(
        tap((data: any) => {
          if (data.totalElements === 0) {
            this.msgService.info({ summaryKey: 'ACTIONS.SEARCH.MESSAGE.NO_RESULTS' })
            return data.size
          }
        }),
        map((data: HistoryPageResult) => {
          if (!data.stream) return [] as UsageTableRow[]
          return data.stream.map(
            (h) =>
              ({
                ...h,
                valueType: Utils.displayValueType(h.usedValue),
                defaultValueType: Utils.displayValueType(h.defaultValue),
                displayDefaultValue: Utils.displayValue(h.defaultValue),
                displayUsedValue: Utils.displayValue(h.usedValue),
                isEqual: Utils.displayEqualityState(h.usedValue, h.defaultValue),
                imagePath: ''
              }) as UsageTableRow
          )
        }),
        catchError((err): Observable<UsageTableRow[]> => {
          this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.PARAMETER'
          console.error('getAllHistoryLatest', err)
          return of([])
        }),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.loading = false
          this.cdr.markForCheck()
        })
      )
      .subscribe((rows) => {
        this.allRows = rows
        this.applyFilterAndSort()
      })
  }

  /**
   * Dialog preparation
   */
  public preparePageActions(): void {
    this.actions = [
      {
        labelKey: 'DIALOG.NAVIGATION.SEARCH.LABEL',
        titleKey: 'DIALOG.NAVIGATION.SEARCH.TOOLTIP',
        actionCallback: () => this.onGoToParameterSearchPage(),
        icon: 'pi pi-list',
        show: 'always'
      }
    ]
  }

  /****************************************************************************
   *  UI Events
   */
  public onCriteriaReset(): void {
    this.criteria = {}
    this.filterText = ''
    this.applyFilterAndSort()
  }

  public onGoToParameterSearchPage() {
    const navigation = this.router.navigate(['../'], { relativeTo: this.route })
    navigation?.catch((err) => console.error(err))
  }

  // Detail => CREATE, COPY, EDIT, VIEW
  public onDetail(mode: ChangeMode, item: ExtendedHistory | undefined, ev?: Event): void {
    ev?.stopPropagation()
    this.changeMode = mode
    this.item4Detail = item // do not manipulate this item here
    this.item4DetailP = {
      id: item?.parameterId,
      name: item?.name,
      applicationId: item?.applicationId,
      productName: item?.productName
    }
    this.displayDetailDialog = true
  }
  public onCloseDetail(refresh: boolean): void {
    this.displayDetailDialog = false
    this.itemId = undefined
    this.item4DetailP = undefined
    if (refresh) {
      this.onReload()
    }
  }

  // History
  public onUsage(ev: Event, item: ExtendedHistory) {
    ev.stopPropagation()
    this.item4Detail = item
    this.item4DetailP = {
      id: item?.parameterId,
      name: item?.name,
      applicationId: item?.applicationId,
      productName: item?.productName
    }
    this.displayUsageDialog = true
  }
  public onCloseUsage() {
    this.displayUsageDialog = false
    this.item4Detail = undefined
    this.item4DetailP = undefined
  }

  public onColumnsChange(activeIds: string[]): void {
    this.displayedColumnKeys = activeIds
  }
  public onFilterChange(event: Filter[]): void {
    this.tableFilters = event
  }
  public onGlobalFilter(value: string): void {
    this.filterText = value
    this.applyFilterAndSort()
  }
  public onClearGlobalFilter(): void {
    this.filterText = ''
    this.applyFilterAndSort()
  }
  public onSortChange(event: Sort): void {
    this.sortField = event.sortColumn
    this.sortDirection = event.sortDirection
  }

  // getting display names within HTML
  public getProductDisplayName(name: string | undefined, allProducts: ExtendedProduct[]): string | undefined {
    return allProducts.find((item) => item.name === name)?.displayName ?? name
  }
  public getAppDisplayName(
    productName: string | undefined,
    appId: string | undefined,
    allProducts: ExtendedProduct[]
  ): string | undefined {
    return (
      allProducts.find((item) => item.name === productName)?.applications?.find((a) => a.appId === appId)?.appName ??
      appId
    )
  }

  public onCalcDuration(start: string, end: string): string {
    if (!start || start === '' || !end || end === '') return ''
    return new Date(Date.parse(end) - Date.parse(start)).toUTCString().split(' ')[4]
  }

  /****************************************************************************
   *  Interactive Data View
   */
  private syncInteractiveColumns(): void {
    this.interactiveColumns = [
      {
        id: 'actions',
        nameKey: 'ACTIONS.LABEL',
        columnType: ColumnType.STRING,
        sortable: false,
        filterable: false
      },
      ...this.columns
    ]
    this.displayedColumnKeys = this.interactiveColumns.map((column) => column.id)
  }

  private applyFilterAndSort(): void {
    const normalizedQuery = this.filterText.trim().toLowerCase()
    if (!normalizedQuery) {
      this.interactiveRows = [...this.allRows]
      return
    }
    this.interactiveRows = this.allRows.filter((row) => {
      const searchFields = [row.productName, row.applicationId, row.name, row['displayName']]
        .filter((value): value is string => typeof value === 'string')
        .join(' ')
        .toLowerCase()
      return searchFields.includes(normalizedQuery)
    })
  }

  private updateSearchParamsFromState(): void {
    const queryParams = {
      productName:
        this.criteria.productName && this.criteria.productName !== '' ? this.criteria.productName : undefined,
      applicationId:
        this.criteria.applicationId && this.criteria.applicationId !== '' ? this.criteria.applicationId : undefined,
      name: this.criteria.name && this.criteria.name !== '' ? this.criteria.name : undefined
    }

    this.router
      .navigate([], {
        relativeTo: this.route,
        queryParams,
        replaceUrl: true,
        queryParamsHandling: 'merge'
      })
      .catch((err) => console.error(err))
  }

  private restoreStateFromQueryParams(): boolean {
    const queryParams = this.route.snapshot.queryParams ?? {}
    const paramKeys = Object.keys(queryParams)

    if (!paramKeys.length) return false

    const criteria: ParameterSearchCriteria = {}
    const productName = queryParams['productName']
    const applicationId = queryParams['applicationId']
    const name = queryParams['name']

    if (productName !== undefined) {
      criteria.productName = productName
    }
    if (applicationId !== undefined) {
      criteria.applicationId = applicationId
    }
    if (name !== undefined) {
      criteria.name = name
    }

    this.criteria = criteria
    this.onSearch(criteria, true)
    return true
  }
}
