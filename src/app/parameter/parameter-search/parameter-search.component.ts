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
  Parameter,
  ParameterPageResult,
  ParameterSearchCriteria,
  ParametersAPIService,
  Product
} from 'src/app/shared/generated'
import { TooltipOnOverflowDirective } from 'src/app/shared/tooltip-on-overflow.directive'
import { Utils } from 'src/app/shared/utils'
import { ParameterCriteriaComponent } from '../parameter-criteria/parameter-criteria.component'
import { ParameterDetailComponent } from '../parameter-detail/parameter-detail.component'
import { ParameterDeleteComponent } from '../parameter-delete/parameter-delete.component'
import { UsageDetailComponent } from '../usage-detail/usage-detail.component'

export type ChangeMode = 'VIEW' | 'COPY' | 'CREATE' | 'EDIT'
export type ExtendedParameter = Parameter & {
  valueType: string
  importValueType: string
  displayValue: string
  isEqual: string
}
export type ParameterTableRow = ExtendedParameter & {
  id: string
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
  selector: 'app-parameter-search',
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
    TooltipOnOverflowDirective,
    TooltipModule,
    TranslateModule,
    // components
    ParameterCriteriaComponent,
    ParameterDetailComponent,
    ParameterDeleteComponent,
    PortalPageComponent,
    UsageDetailComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './parameter-search.component.html',
  styleUrls: ['./parameter-search.component.scss']
})
export class ParameterSearchComponent implements OnInit {
  // dialog
  private readonly route = inject(ActivatedRoute)
  private readonly router = inject(Router)
  private readonly user = inject(UserService)
  private readonly slotService = inject(SlotService)
  private readonly translate = inject(TranslateService)
  private readonly msgService = inject(PortalMessageService)
  private readonly parameterApi = inject(ParametersAPIService)
  private readonly cdr = inject(ChangeDetectorRef)
  private readonly destroyRef = inject(DestroyRef)

  public loading = false
  public exceptionKey: string | undefined = undefined
  public exceptionKeyMeta: string | undefined = undefined
  public changeMode: ChangeMode = 'VIEW'
  public dateFormat: string = this.user.lang$.getValue() === 'de' ? 'dd.MM.yyyy HH:mm:ss' : 'M/d/yy, hh:mm:ss a'
  public refreshUsedProducts = false
  public displayDetailDialog = false
  public displayDeleteDialog = false
  public displayUsageDetailDialog = false
  public actions: Action[] = []

  public interactiveColumns: DataTableColumn[] = []
  public displayedColumnKeys: string[] = []
  public interactiveRows: ParameterTableRow[] = []
  private allRows: ParameterTableRow[] = []
  public filterText = ''
  public sortField = 'name'
  public sortDirection: DataSortDirection = DataSortDirection.NONE
  public tableFilters: Filter[] = []

  // data
  public criteria: ParameterSearchCriteria = {}
  public metaData$!: Observable<AllMetaData>
  public usedProducts$ = new ReplaySubject<Product[]>(1) // getting data from bff endpoint
  public itemId: string | undefined // used on detail
  public item4Detail: Parameter | undefined // used on detail
  public item4Delete: Parameter | undefined // used on deletion
  // slot configuration: get product infos via remote component
  public slotName = 'onecx-product-data'
  public isComponentDefined$: Observable<boolean> = this.slotService.isSomeComponentDefinedForSlot(this.slotName)
  public productData$ = new BehaviorSubject<ProductAbstract[] | undefined>(undefined) // product infos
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
      id: 'value',
      nameKey: 'PARAMETER.VALUE',
      tooltipKey: 'PARAMETER.TOOLTIPS.VALUE',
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
      nameKey: 'PARAMETER.EQUAL',
      tooltipKey: 'PARAMETER.TOOLTIPS.EQUAL',
      columnType: ColumnType.STRING
    },
    {
      id: 'applicationId',
      nameKey: 'PARAMETER.PRODUCT_APP',
      tooltipKey: 'PARAMETER.TOOLTIPS.PRODUCT_APP',
      columnType: ColumnType.STRING,
      sortable: true
    },
    {
      id: 'operator',
      nameKey: 'PARAMETER.OPERATOR',
      tooltipKey: 'PARAMETER.TOOLTIPS.OPERATOR',
      columnType: ColumnType.STRING
    },
    {
      id: 'modificationDate',
      nameKey: 'INTERNAL.MODIFICATION_DATE',
      tooltipKey: 'INTERNAL.TOOLTIPS.MODIFICATION_DATE',
      columnType: ColumnType.DATE,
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
  public onGoToLatestUsagePage(): void {
    const navigation = this.router.navigate(['./usage'], { relativeTo: this.route })
    navigation?.catch((err) => console.error(err))
  }

  /****************************************************************************
   * GET DATA
   */
  // get used products (used === assigned to data)
  private getUsedProducts() {
    this.parameterApi
      .getAllProducts()
      .pipe(
        catchError((err): Observable<Product[]> => {
          this.exceptionKeyMeta = 'EXCEPTIONS.HTTP_STATUS_' + err.status + '.PRODUCTS'
          console.error('getAllProducts', err)
          return of([])
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((v) => this.usedProducts$.next(v))
  }

  // combine used products with product info from product store
  private getMetaData() {
    this.exceptionKeyMeta = undefined
    // combine all product infos and used products to one meta data structure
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
      aps.sort(Utils.sortByDisplayName)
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
    ups.sort(Utils.sortByDisplayName)
    return ups
  }

  private combineProducts(aP: ExtendedProduct[], uP: ExtendedProduct[]): AllMetaData {
    // convert/enrich used products if product data are available
    if (aP?.length > 0 && uP.length > 0) {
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
      uP.sort(Utils.sortByDisplayName)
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
    this.parameterApi
      .searchParametersByCriteria({ parameterSearchCriteria: { ...this.criteria } })
      .pipe(
        tap((data: any) => {
          if (data.totalElements === 0) {
            this.msgService.info({ summaryKey: 'ACTIONS.SEARCH.MESSAGE.NO_RESULTS' })
          }
        }),
        map((data: ParameterPageResult) => {
          if (!data.stream) return [] as ParameterTableRow[]
          return data.stream.map(
            (p) =>
              ({
                ...p,
                id: p.id ?? '',
                displayName: p.displayName ?? p.name,
                valueType: Utils.displayValueType(p.value),
                importValueType: Utils.displayValueType(p.importValue),
                displayValue: Utils.displayValue2(p.value, p.importValue),
                isEqual: Utils.displayEqualityState(p.value, p.importValue),
                imagePath: ''
              }) as ParameterTableRow
          )
        }),
        catchError((err): Observable<ParameterTableRow[]> => {
          this.exceptionKey = 'EXCEPTIONS.HTTP_STATUS_' + Utils.mapping_error_status(err.status) + '.PARAMETERS'
          console.error('searchParametersByCriteria', err)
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
  private preparePageActions(): void {
    this.actions = [
      {
        labelKey: 'ACTIONS.CREATE.LABEL',
        titleKey: 'ACTIONS.CREATE.TOOLTIP',
        actionCallback: () => this.onDetail('CREATE', undefined),
        icon: 'pi pi-plus',
        show: 'always',
        permission: 'PARAMETER#EDIT'
      },
      {
        labelKey: 'DIALOG.NAVIGATION.LATEST_USAGE.LABEL',
        titleKey: 'DIALOG.NAVIGATION.LATEST_USAGE.TOOLTIP',
        actionCallback: () => this.onGoToLatestUsagePage(),
        icon: 'pi pi-history',
        show: 'always',
        permission: 'USAGE#SEARCH'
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
    this.onSearch({}, true)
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

  // Detail => CREATE, COPY, EDIT, VIEW
  public onDetail(mode: ChangeMode, item: Parameter | undefined, ev?: Event): void {
    ev?.stopPropagation()
    this.changeMode = mode
    this.item4Detail = { ...item }
    this.itemId = item?.id
    this.displayDetailDialog = true
  }
  public onCloseDetail(refresh: boolean): void {
    this.displayDetailDialog = false
    this.itemId = undefined
    if (refresh) {
      this.onReload()
    }
  }

  // DELETE => Ask for confirmation
  public onDelete(ev: Event, item: Parameter): void {
    ev.stopPropagation()
    this.item4Delete = { ...item }
    this.displayDeleteDialog = true
  }
  public onDeleteClosed(deleted: boolean): void {
    if (deleted) {
      const remainingForProduct = this.allRows.filter((d) => d.productName === this.item4Delete?.productName)
      if (remainingForProduct.length === 0) this.onReload()
      else this.onSearch({}, true)
    }
    this.displayDeleteDialog = false
    this.item4Delete = undefined
  }

  // Usage / History
  public onDetailUsage(ev: Event, item: Parameter) {
    ev.stopPropagation()
    this.item4Detail = item
    this.displayUsageDetailDialog = true
  }
  public onCloseUsageDetail() {
    this.displayUsageDetailDialog = false
    this.item4Detail = undefined
  }

  /****************************************************************************
   *  UI Helper
   */
  public getProductDisplayName(name?: string | undefined, allProducts?: ExtendedProduct[]): string | undefined {
    if (!allProducts || allProducts.length === 0) return name
    return allProducts.find((item) => item.name === name)?.displayName ?? name
  }
  public getAppDisplayName(
    productName?: string | undefined,
    appId?: string | undefined,
    allProducts?: ExtendedProduct[]
  ): string | undefined {
    if (!allProducts || allProducts.length === 0) return productName
    return (
      allProducts.find((item) => item.name === productName)?.applications?.find((a) => a.appId === appId)?.appName ??
      appId
    )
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
      const searchFields = [row.productName ?? '', row.applicationId ?? '', row.name ?? '', row.displayName ?? '']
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
    const queryParams = this.route.snapshot.queryParams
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
