'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

type AnyProps = Record<string, any>;

export interface PaginationConfig {
  current?: number;
  pageSize?: number;
  total?: number;
  showSizeChanger?: boolean;
  showQuickJumper?: boolean;
  pageSizeOptions?: string[] | number[];
  showTotal?: (total: number, range: [number, number]) => React.ReactNode;
  onChange?: (page: number, pageSize: number) => void;
  onShowSizeChange?: (current: number, size: number) => void;
  [key: string]: any;
}

export interface TableColumn {
  title?: React.ReactNode;
  dataIndex?: string | string[];
  key?: React.Key;
  width?: number | string;
  fixed?: boolean | 'left' | 'right' | string;
  align?: 'left' | 'center' | 'right' | string;
  sorter?: boolean | ((a: any, b: any) => number) | Record<string, any>;
  filters?: Array<{ text: React.ReactNode; value: any }>;
  onFilter?: (value: any, record: any) => boolean;
  render?: (value: any, record: any, index: number) => React.ReactNode;
  [key: string]: any;
}

export interface TableProps {
  dataSource?: any[];
  columns?: TableColumn[];
  loading?: boolean;
  rowKey?: string | ((record: any) => React.Key);
  pagination?: false | PaginationConfig;
  scroll?: { x?: number | string | boolean; y?: number | string };
  onRow?: (record: any, index?: number) => AnyProps;
  onChange?: (pagination: any, filters: any, sorter: any, extra?: any) => void;
  rowSelection?: {
    selectedRowKeys?: React.Key[];
    onChange?: (selectedRowKeys: React.Key[], selectedRows: any[]) => void;
    [key: string]: any;
  };
  bordered?: boolean;
  size?: 'small' | 'middle' | 'large' | string;
  expandedRowRender?: (record: any, index?: number) => React.ReactNode;
  expandable?: { expandedRowRender?: (record: any, index?: number) => React.ReactNode; [key: string]: any };
  className?: string;
  style?: React.CSSProperties;
  [key: string]: any;
}

export const Layout = Object.assign(
  ({ children, className = '', style, ...rest }: AnyProps) => (
    <div className={`min-h-screen bg-slate-50 ${className}`} style={style} {...rest}>{children}</div>
  ),
  {
    Header: ({ children, className = '', style, ...rest }: AnyProps) => (
      <header className={`px-6 py-4 bg-white border-b border-slate-200 ${className}`} style={style} {...rest}>{children}</header>
    ),
    Content: ({ children, className = '', style, ...rest }: AnyProps) => (
      <main className={`p-6 ${className}`} style={style} {...rest}>{children}</main>
    ),
    Sider: ({ children, className = '', style, ...rest }: AnyProps) => (
      <aside className={`bg-white border-r border-slate-200 ${className}`} style={style} {...rest}>{children}</aside>
    ),
    Footer: ({ children, className = '', style, ...rest }: AnyProps) => (
      <footer className={`px-6 py-4 border-t border-slate-200 ${className}`} style={style} {...rest}>{children}</footer>
    ),
  },
);

export const Card = Object.assign(
  ({ title, extra, children, className = '', style, loading, bodyStyle, hoverable, size, ...rest }: AnyProps) => (
    <div className={`rounded-lg border border-slate-200 bg-white shadow-xs ${hoverable ? 'hover:shadow-md transition-shadow' : ''} ${className}`} style={style} {...rest}>
      {(title || extra) && (
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="font-semibold text-slate-900">{title}</div>
          {extra && <div>{extra}</div>}
        </div>
      )}
      <div className={size === 'small' ? 'p-3' : 'p-5'} style={bodyStyle}>
        {loading ? <div className="h-16 animate-pulse rounded bg-slate-100" /> : children}
      </div>
    </div>
  ),
  {
    Meta: ({ title, description, avatar }: AnyProps) => (
      <div className="flex items-start gap-3">
        {avatar}
        <div>
          {title && <div className="font-medium text-slate-900">{title}</div>}
          {description && <div className="text-sm text-slate-500">{description}</div>}
        </div>
      </div>
    ),
  },
);

export function Row({ children, gutter, align, justify, className = '', style }: AnyProps) {
  const gap = Array.isArray(gutter) ? gutter[0] : typeof gutter === 'number' ? gutter : 16;
  return (
    <div
      className={`grid grid-cols-24 ${className}`}
      style={{
        gap: `${gap}px`,
        alignItems: align === 'middle' ? 'center' : align === 'bottom' ? 'flex-end' : undefined,
        justifyContent: justify,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Col({ span = 24, xs, sm, md, lg, xl, children, className = '', style }: AnyProps) {
  const s = Math.max(1, Math.min(24, Number(span || lg || md || sm || xs || 24)));
  return (
    <div className={className} style={{ gridColumn: `span ${s} / span ${s}`, ...style }}>
      {children}
    </div>
  );
}

export function Button({ type = 'default', htmlType = 'button', size, icon, loading, danger, disabled, block, children, className = '', onClick, style, ...rest }: AnyProps) {
  const variantCls =
    type === 'primary'
      ? danger ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-slate-900 text-white hover:bg-slate-800'
      : type === 'link'
        ? danger ? 'text-red-600 hover:underline bg-transparent px-1' : 'text-blue-600 hover:underline bg-transparent px-1'
        : type === 'text'
          ? 'text-slate-700 hover:bg-slate-100 bg-transparent'
          : danger ? 'border border-red-300 text-red-600 bg-white hover:bg-red-50' : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50';
  const sizeCls = size === 'small' ? 'px-2.5 py-1 text-xs' : size === 'large' ? 'px-5 py-2.5 text-sm' : 'px-3.5 py-1.5 text-sm';
  return (
    <button
      type={htmlType}
      disabled={disabled || loading}
      onClick={onClick}
      style={style}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:opacity-50 ${block ? 'w-full' : ''} ${variantCls} ${sizeCls} ${className}`}
      {...rest}
    >
      {loading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {icon}
      {children}
    </button>
  );
}

const TAG_COLORS: Record<string, string> = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  error: 'bg-red-50 text-red-700 border-red-200',
  orange: 'bg-orange-50 text-orange-700 border-orange-200',
  gold: 'bg-amber-50 text-amber-700 border-amber-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  processing: 'bg-blue-50 text-blue-700 border-blue-200',
  purple: 'bg-purple-50 text-purple-700 border-purple-200',
  cyan: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  magenta: 'bg-pink-50 text-pink-700 border-pink-200',
  default: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function Tag({ color = 'default', icon, children, className = '', style, onClick, ...rest }: AnyProps) {
  const cls = TAG_COLORS[String(color)] || TAG_COLORS.default;
  return (
    <span onClick={onClick} style={style} className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium ${cls} ${className}`} {...rest}>
      {icon}
      {children}
    </span>
  );
}

export function TextArea({ rows = 3, value, defaultValue, onChange, placeholder, className = '', style, ...rest }: {
  rows?: number;
  value?: string;
  defaultValue?: string;
  onChange?: React.ChangeEventHandler<HTMLTextAreaElement>;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  [key: string]: any;
}) {
  return (
    <textarea
      rows={rows}
      value={value}
      defaultValue={defaultValue}
      onChange={onChange}
      placeholder={placeholder}
      style={style}
      className={`w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm focus:border-slate-400 focus:outline-none ${className}`}
      {...rest}
    />
  );
}

export const Input = Object.assign(
  ({ prefix, suffix, addonBefore, addonAfter, allowClear, size, onPressEnter, className = '', style, onChange, ...rest }: {
    prefix?: React.ReactNode;
    suffix?: React.ReactNode;
    addonBefore?: React.ReactNode;
    addonAfter?: React.ReactNode;
    allowClear?: boolean;
    size?: 'small' | 'middle' | 'large' | string;
    onPressEnter?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
    onChange?: React.ChangeEventHandler<HTMLInputElement>;
    className?: string;
    style?: React.CSSProperties;
    [key: string]: any;
  }) => (
    <div className={`relative inline-flex w-full items-center rounded-md border border-slate-200 bg-white ${className}`} style={style}>
      {prefix && <span className="pl-2.5 text-slate-400">{prefix}</span>}
      <input
        onChange={onChange}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onPressEnter?.(e);
        }}
        className={`w-full bg-transparent px-3 ${size === 'small' ? 'py-1 text-xs' : size === 'large' ? 'py-2.5 text-sm' : 'py-1.5 text-sm'} focus:outline-none`}
        {...rest}
      />
      {suffix && <span className="pr-2.5 text-slate-400">{suffix}</span>}
    </div>
  ),
  {
    Search: ({ onSearch, enterButton, onChange, ...rest }: {
      onSearch?: (value: string, event?: any) => void;
      onChange?: React.ChangeEventHandler<HTMLInputElement>;
      enterButton?: React.ReactNode;
      [key: string]: any;
    }) => (
      <Input {...rest} onChange={onChange} onPressEnter={(e: any) => onSearch?.(e.target.value, e)} />
    ),
    TextArea,
    Password: (props: AnyProps) => <Input type="password" {...props} />,
  },
);

export function InputNumber({ value, defaultValue, onChange, min, max, step, placeholder, className = '', style, ...rest }: {
  value?: number | null;
  defaultValue?: number;
  onChange?: (value: number | null) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  [key: string]: any;
}) {
  return (
    <input
      type="number"
      value={value ?? ''}
      defaultValue={defaultValue}
      min={min}
      max={max}
      step={step}
      placeholder={placeholder}
      onChange={(e) => onChange?.(e.target.value === '' ? null : Number(e.target.value))}
      style={style}
      className={`w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-slate-400 focus:outline-none ${className}`}
      {...rest}
    />
  );
}

function SelectOption({ value, children, disabled }: AnyProps) {
  return <option value={value} disabled={disabled}>{children}</option>;
}

export const Select = Object.assign(
  ({ value, defaultValue, onChange, options, placeholder, children, allowClear, mode, showSearch, className = '', style, ...rest }: {
    value?: any;
    defaultValue?: any;
    onChange?: (value: any, option?: any) => void;
    options?: Array<{ value: any; label: React.ReactNode; disabled?: boolean }>;
    placeholder?: string;
    children?: React.ReactNode;
    allowClear?: boolean;
    mode?: 'multiple' | 'tags' | string;
    showSearch?: boolean;
    className?: string;
    style?: React.CSSProperties;
    [key: string]: any;
  }) => {
    const multiple = mode === 'multiple' || mode === 'tags';
    return (
      <select
        multiple={multiple}
        value={value}
        defaultValue={defaultValue}
        onChange={(e) => {
          if (multiple) {
            const vals = Array.from(e.target.selectedOptions).map((o) => o.value);
            onChange?.(vals);
          } else {
            onChange?.(e.target.value);
          }
        }}
        style={style}
        className={`w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm focus:border-slate-400 focus:outline-none ${className}`}
        {...rest}
      >
        {placeholder && !multiple && <option value="">{placeholder}</option>}
        {Array.isArray(options)
          ? options.map((opt: any) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>{opt.label}</option>
            ))
          : children}
      </select>
    );
  },
  { Option: SelectOption },
);

const TabsContext = createContext<{ activeKey: string; onChange: (k: string) => void }>({ activeKey: '', onChange: () => {} });

function TabPaneContent({ tab, children }: AnyProps) {
  return <div>{children}</div>;
}

export const Tabs = Object.assign(
  ({ activeKey, defaultActiveKey, onChange, items, children, className = '', style, tabBarExtraContent }: {
    activeKey?: string;
    defaultActiveKey?: string;
    onChange?: (activeKey: any) => void;
    items?: Array<{ key: string; label: React.ReactNode; children?: React.ReactNode; icon?: React.ReactNode }>;
    children?: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
    tabBarExtraContent?: React.ReactNode;
    [key: string]: any;
  }) => {
    const childPanes: Array<{ key: string; label: React.ReactNode; children: React.ReactNode }> = [];
    React.Children.forEach(children, (child: any) => {
      if (React.isValidElement(child)) {
        const p: any = child.props;
        childPanes.push({ key: String(child.key ?? p.tab ?? childPanes.length), label: p.tab, children: p.children });
      }
    });
    const list = items ?? childPanes;
    const [internalKey, setInternalKey] = useState<string>(String(defaultActiveKey ?? list[0]?.key ?? ''));
    const current = activeKey !== undefined ? String(activeKey) : internalKey;
    const handle = (k: string) => {
      if (activeKey === undefined) setInternalKey(k);
      onChange?.(k);
    };
    const activeItem = list.find((i: any) => String(i.key) === current) ?? list[0];
    return (
      <TabsContext.Provider value={{ activeKey: current, onChange: handle }}>
        <div className={className} style={style}>
          <div className="mb-4 flex items-center justify-between border-b border-slate-200">
            <div className="flex gap-1 overflow-x-auto">
              {list.map((item: any) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handle(String(item.key))}
                  className={`border-b-2 px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                    String(item.key) === current
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {tabBarExtraContent && <div>{tabBarExtraContent}</div>}
          </div>
          {activeItem?.children}
        </div>
      </TabsContext.Provider>
    );
  },
  { TabPane: TabPaneContent },
);

export function Table({ dataSource = [], columns = [], loading, rowKey = 'id', pagination, scroll, onRow, rowSelection, className = '', style, size }: TableProps) {
  const rows = Array.isArray(dataSource) ? dataSource : [];
  if (loading) return <div className="py-12 text-center text-sm text-slate-500">Loading...</div>;
  return (
    <div className={`w-full overflow-x-auto ${className}`} style={style}>
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            {columns.map((col: any, idx: number) => (
              <th key={col.key ?? col.dataIndex ?? idx} className="px-4 py-3 whitespace-nowrap" style={{ textAlign: col.align || 'left', width: col.width }}>
                {col.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={Math.max(1, columns.length)} className="px-4 py-8 text-center text-slate-400">
                No data
              </td>
            </tr>
          ) : (
            rows.map((record: any, rIdx: number) => {
              const rk = typeof rowKey === 'function' ? rowKey(record) : record?.[rowKey] ?? rIdx;
              const rowProps = onRow ? onRow(record, rIdx) : {};
              return (
                <tr key={rk} className="hover:bg-slate-50/60" {...rowProps}>
                  {columns.map((col: any, cIdx: number) => {
                    const val = col.dataIndex
                      ? Array.isArray(col.dataIndex)
                        ? col.dataIndex.reduce((acc: any, k: string) => acc?.[k], record)
                        : record?.[col.dataIndex]
                      : undefined;
                    return (
                      <td key={col.key ?? col.dataIndex ?? cIdx} className={size === 'small' ? 'px-3 py-2' : 'px-4 py-3'} style={{ textAlign: col.align || 'left' }}>
                        {col.render ? col.render(val, record, rIdx) : val ?? '—'}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Modal({ open, visible, title, onCancel, onOk, footer, width = 560, children, okText = 'OK', cancelText = 'Cancel', confirmLoading, destroyOnClose }: AnyProps) {
  const isOpen = open ?? visible ?? false;
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onCancel}>
      <div className="max-h-[90vh] w-full overflow-y-auto rounded-lg bg-white p-6 shadow-xl" style={{ maxWidth: typeof width === 'number' ? `${width}px` : width }} onClick={(e) => e.stopPropagation()}>
        {title && <div className="mb-4 border-b border-slate-100 pb-3 text-lg font-semibold text-slate-900">{title}</div>}
        <div>{children}</div>
        {footer !== null && (
          <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-3">
            {footer !== undefined ? (
              footer
            ) : (
              <>
                <Button onClick={onCancel}>{cancelText}</Button>
                {onOk && <Button type="primary" loading={confirmLoading} onClick={onOk}>{okText}</Button>}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function Drawer({ open, visible, title, onClose, width = 480, extra, children }: AnyProps) {
  const isOpen = open ?? visible ?? false;
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div className="h-full w-full overflow-y-auto bg-white p-6 shadow-xl" style={{ maxWidth: typeof width === 'number' ? `${width}px` : width }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="text-lg font-semibold text-slate-900">{title}</div>
          <div className="flex items-center gap-2">
            {extra}
            <Button size="small" onClick={onClose}>Close</Button>
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

function createFormInstance() {
  let values: Record<string, any> = {};
  return {
    getFieldValue: (name: string) => values[name],
    getFieldsValue: () => ({ ...values }),
    setFieldsValue: (next: Record<string, any>) => { values = { ...values, ...next }; },
    resetFields: () => { values = {}; },
    validateFields: async () => ({ ...values }),
    submit: () => {},
  };
}

/** Field descriptor and operations supplied to a `Form.List` render function. */
export interface FormListField {
  key: number;
  name: number;
}

export interface FormListOperations {
  add: (defaultValue?: any) => void;
  remove: (index: number | number[]) => void;
  move: (from: number, to: number) => void;
}

type FormListRender = (fields: FormListField[], operations: FormListOperations) => React.ReactNode;

/**
 * Stateful list field. Keeps its own rows and mirrors them into the owning form
 * instance so `onFinish` receives the array instead of an empty placeholder.
 *
 * The overloads matter: a union of `ReactNode | FormListRender` prevents
 * TypeScript from contextually typing the render callback, which leaves the
 * `fields` / `add` / `remove` parameters implicitly `any`.
 */
function FormList(props: AnyProps & {
  name?: string | number;
  children?: FormListRender;
}): React.ReactElement;
function FormList(props: AnyProps & {
  name?: string | number;
  children?: React.ReactNode;
}): React.ReactElement;
function FormList({ name, children, form, initialValue }: AnyProps & {
  name?: string | number;
  children?: React.ReactNode | FormListRender;
}) {
  const initial = initialValue ?? (typeof name === 'string' ? form?.getFieldsValue?.()?.[name] : undefined);
  const [items, setItems] = useState<any[]>(() =>
    Array.isArray(initial) && initial.length > 0 ? initial.map((item) => ({ ...item })) : [{}],
  );

  useEffect(() => {
    if (form && typeof name === 'string') form.setFieldsValue({ [name]: items });
  }, [form, name, items]);

  const operations: FormListOperations = {
    add: (defaultValue) => setItems((previous) => [...previous, defaultValue ?? {}]),
    remove: (index) => setItems((previous) => {
      const removed = Array.isArray(index) ? index : [index];
      return previous.filter((_, position) => !removed.includes(position));
    }),
    move: (from, to) => setItems((previous) => {
      if (from < 0 || to < 0 || from >= previous.length || to >= previous.length) return previous;
      const next = [...previous];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    }),
  };

  if (typeof children !== 'function') return <>{children}</>;
  return <>{children(items.map((_, index) => ({ key: index, name: index })), operations)}</>;
}

export const Form = Object.assign(
  ({ form, onFinish, onValuesChange, layout, children, initialValues, className = '' }: {
    form?: any;
    onFinish?: (values: any) => void;
    onValuesChange?: (changedValues: any, allValues: any) => void;
    layout?: 'horizontal' | 'vertical' | 'inline' | string;
    children?: React.ReactNode;
    initialValues?: Record<string, any>;
    className?: string;
    [key: string]: any;
  }) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const obj: Record<string, any> = { ...(initialValues || {}), ...(form?.getFieldsValue?.() || {}) };
        fd.forEach((v, k) => { obj[k] = v; });
        onFinish?.(obj);
      }}
      className={`space-y-4 ${className}`}
    >
      {children}
    </form>
  ),
  {
    useForm: (external?: any): [ReturnType<typeof createFormInstance>] => {
      const [instance] = useState(() => external || createFormInstance());
      return [instance];
    },
    Item: ({ label, name, required, rules, children, extra, help, className = '' }: AnyProps) => {
      const isReq = required || (Array.isArray(rules) && rules.some((r: any) => r?.required));
      return (
        <div className={`space-y-1 ${className}`}>
          {label && (
            <label className="block text-xs font-medium text-slate-700">
              {isReq && <span className="mr-1 text-red-500">*</span>}
              {label}
            </label>
          )}
          <div>
            {React.isValidElement(children) && name
              ? React.cloneElement(children as React.ReactElement<any>, { name })
              : children}
          </div>
          {(help || extra) && <div className="text-xs text-slate-500">{help || extra}</div>}
        </div>
      );
    },
    List: FormList,
  },
);

export const Typography = {
  Title: ({ level = 3, children, className = '', style }: AnyProps) => {
    const sizes: Record<number, string> = { 1: 'text-3xl', 2: 'text-2xl', 3: 'text-xl', 4: 'text-lg', 5: 'text-base' };
    return <h2 className={`font-bold text-slate-900 ${sizes[level] || 'text-xl'} ${className}`} style={style}>{children}</h2>;
  },
  Text: ({ type, strong, code, children, className = '', style }: AnyProps) => {
    const color = type === 'secondary' ? 'text-slate-500' : type === 'danger' ? 'text-red-600' : type === 'success' ? 'text-emerald-600' : type === 'warning' ? 'text-amber-600' : 'text-slate-900';
    return <span className={`${color} ${strong ? 'font-semibold' : ''} ${code ? 'rounded bg-slate-100 px-1 font-mono text-xs' : ''} ${className}`} style={style}>{children}</span>;
  },
  Paragraph: ({ children, className = '', style }: AnyProps) => (
    <p className={`text-sm text-slate-600 ${className}`} style={style}>{children}</p>
  ),
  Link: ({ children, href, onClick, className = '' }: AnyProps) => (
    <a href={href} onClick={onClick} className={`text-blue-600 hover:underline ${className}`}>{children}</a>
  ),
};

export function Space({ direction = 'horizontal', size = 8, wrap, children, className = '', style }: AnyProps) {
  const gap = size === 'large' ? 16 : size === 'middle' ? 12 : size === 'small' ? 4 : Number(size) || 8;
  return (
    <div
      className={`inline-flex ${direction === 'vertical' ? 'flex-col' : 'flex-row items-center'} ${wrap ? 'flex-wrap' : ''} ${className}`}
      style={{ gap: `${gap}px`, ...style }}
    >
      {children}
    </div>
  );
}

export function Statistic({ title, value, prefix, suffix, precision, formatter, valueStyle, className = '' }: {
  title?: React.ReactNode;
  value?: any;
  prefix?: React.ReactNode;
  suffix?: React.ReactNode;
  precision?: number;
  formatter?: (value: any) => React.ReactNode;
  valueStyle?: React.CSSProperties;
  className?: string;
  [key: string]: any;
}) {
  const raw = typeof value === 'number' && precision !== undefined ? value.toFixed(precision) : value;
  const display = formatter ? formatter(value ?? 0) : raw;
  return (
    <div className={className}>
      {title && <div className="text-xs font-medium text-slate-500">{title}</div>}
      <div className="mt-1 flex items-baseline gap-1 text-2xl font-bold text-slate-900" style={valueStyle}>
        {prefix && <span className="text-base">{prefix}</span>}
        <span>{display ?? 0}</span>
        {suffix && <span className="text-sm font-normal text-slate-500">{suffix}</span>}
      </div>
    </div>
  );
}

export function Progress({ percent = 0, strokeColor, showInfo = true, format, status, size, className = '' }: AnyProps) {
  const pct = Math.max(0, Math.min(100, Number(percent) || 0));
  const color = strokeColor || (status === 'exception' ? '#ef4444' : status === 'success' ? '#10b981' : '#0f172a');
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <div className={`w-full overflow-hidden rounded-full bg-slate-200 ${size === 'small' ? 'h-1.5' : 'h-2.5'}`}>
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: typeof color === 'string' ? color : '#0f172a' }} />
      </div>
      {showInfo && <span className="text-xs text-slate-600 whitespace-nowrap">{format ? format(pct) : `${pct.toFixed(0)}%`}</span>}
    </div>
  );
}

export function Alert({ message: msg, title, description, type = 'info', showIcon, closable, onClose, action, className = '', style }: AnyProps) {
  const cls: Record<string, string> = {
    success: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    info: 'bg-blue-50 border-blue-200 text-blue-900',
    warning: 'bg-amber-50 border-amber-200 text-amber-900',
    error: 'bg-red-50 border-red-200 text-red-900',
  };
  return (
    <div className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 text-sm ${cls[type] || cls.info} ${className}`} style={style}>
      <div>
        {(msg || title) && <div className="font-medium">{msg || title}</div>}
        {description && <div className="mt-0.5 text-xs opacity-90">{description}</div>}
      </div>
      {action}
      {closable && <button type="button" onClick={onClose} className="text-xs opacity-70 hover:opacity-100">✕</button>}
    </div>
  );
}

export function Badge({ count, status, text, color, dot, children, className = '', style }: AnyProps) {
  if (status || text) {
    const dotColor = status === 'success' || color === 'green' ? 'bg-emerald-500' : status === 'error' || color === 'red' ? 'bg-red-500' : status === 'warning' || color === 'orange' ? 'bg-amber-500' : 'bg-blue-500';
    return (
      <span className={`inline-flex items-center gap-1.5 text-xs ${className}`} style={style}>
        <span className={`h-2 w-2 rounded-full ${dotColor}`} />
        {text}
        {children}
      </span>
    );
  }
  return (
    <span className={`relative inline-flex items-center ${className}`} style={style}>
      {children}
      {(count !== undefined && count > 0) || dot ? (
        <span className="ml-1 inline-flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
          {dot ? '' : count}
        </span>
      ) : null}
    </span>
  );
}

export function Divider({ children, orientation, style, className = '' }: AnyProps) {
  return (
    <div className={`my-4 flex items-center gap-3 ${className}`} style={style}>
      <div className="h-px flex-1 bg-slate-200" />
      {children && <span className="text-xs font-medium text-slate-500">{children}</span>}
      {children && <div className="h-px flex-1 bg-slate-200" />}
    </div>
  );
}

export function Spin({ spinning = true, size, children, tip, style }: AnyProps) {
  if (!children) {
    return spinning ? <div className="flex items-center justify-center p-4 text-sm text-slate-500" style={style}>{tip || 'Loading...'}</div> : null;
  }
  return <div className="relative">{children}</div>;
}

export const Empty = Object.assign(
  ({ description = 'No data', children, className = '' }: AnyProps) => (
    <div className={`flex flex-col items-center justify-center py-8 text-center text-sm text-slate-400 ${className}`}>
      <div>{description}</div>
      {children}
    </div>
  ),
  { PRESENTED_IMAGE_SIMPLE: 'simple' },
);

export function Tooltip({ title, children }: AnyProps) {
  return <span title={typeof title === 'string' ? title : undefined}>{children}</span>;
}

export function Popover({ title, content, children }: AnyProps) {
  return <span title={typeof title === 'string' ? title : undefined}>{children}</span>;
}

export function Popconfirm({ title, onConfirm, children }: AnyProps) {
  return (
    <span
      onClick={(e) => {
        e.stopPropagation();
        if (typeof window === 'undefined' || window.confirm(typeof title === 'string' ? title : 'Are you sure?')) {
          onConfirm?.();
        }
      }}
    >
      {children}
    </span>
  );
}

export const List = Object.assign(
  ({ dataSource = [], renderItem, header, footer, loading, className = '' }: {
    dataSource?: any[];
    renderItem?: (item: any, index: number) => React.ReactNode;
    header?: React.ReactNode;
    footer?: React.ReactNode;
    loading?: boolean;
    className?: string;
    [key: string]: any;
  }) => (
    <div className={`divide-y divide-slate-100 rounded-md border border-slate-200 bg-white ${className}`}>
      {header && <div className="px-4 py-2.5 font-medium">{header}</div>}
      {loading ? (
        <div className="p-4 text-center text-sm text-slate-400">Loading...</div>
      ) : (
        (dataSource || []).map((item: any, idx: number) => <div key={item?.id ?? idx} className="px-4 py-3">{renderItem?.(item, idx)}</div>)
      )}
      {footer && <div className="px-4 py-2.5">{footer}</div>}
    </div>
  ),
  {
    Item: Object.assign(
      ({ children, actions, extra }: AnyProps) => (
        <div className="flex items-center justify-between gap-4">
          <div className="flex-1">{children}</div>
          {extra}
          {actions && <div className="flex gap-2">{actions}</div>}
        </div>
      ),
      {
        Meta: ({ avatar, title, description }: AnyProps) => (
          <div className="flex items-start gap-3">
            {avatar}
            <div>
              <div className="font-medium text-slate-900">{title}</div>
              {description && <div className="text-xs text-slate-500">{description}</div>}
            </div>
          </div>
        ),
      },
    ),
  },
);

export function Avatar({ src, icon, size = 32, children, className = '', style }: AnyProps) {
  const px = typeof size === 'number' ? size : size === 'large' ? 40 : size === 'small' ? 24 : 32;
  return (
    <span style={{ width: px, height: px, ...style }} className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 text-xs font-semibold text-slate-700 ${className}`}>
      {src ? <img src={src} alt="" className="h-full w-full object-cover" /> : icon || children}
    </span>
  );
}

export function Switch({ checked, defaultChecked, onChange, disabled, size }: {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean, event?: any) => void;
  disabled?: boolean;
  size?: string;
  [key: string]: any;
}) {
  const [internal, setInternal] = useState(!!defaultChecked);
  const active = checked !== undefined ? checked : internal;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      disabled={disabled}
      onClick={() => {
        const next = !active;
        if (checked === undefined) setInternal(next);
        onChange?.(next);
      }}
      className={`relative inline-flex shrink-0 cursor-pointer items-center rounded-full transition-colors ${size === 'small' ? 'h-4 w-7' : 'h-5 w-9'} ${active ? 'bg-slate-900' : 'bg-slate-300'}`}
    >
      <span className={`inline-block rounded-full bg-white transition-transform ${size === 'small' ? 'h-3 w-3' : 'h-4 w-4'} ${active ? 'translate-x-4' : 'translate-x-0.5'}`} />
    </button>
  );
}

export function Checkbox({ checked, defaultChecked, onChange, children, disabled }: {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (e: any) => void;
  children?: React.ReactNode;
  disabled?: boolean;
  [key: string]: any;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
      <input type="checkbox" checked={checked} defaultChecked={defaultChecked} disabled={disabled} onChange={onChange} className="rounded border-slate-300" />
      {children}
    </label>
  );
}

export const Radio = Object.assign(
  ({ value, checked, children, ...rest }: AnyProps) => (
    <label className="inline-flex items-center gap-1.5 text-sm">
      <input type="radio" value={value} checked={checked} {...rest} />
      {children}
    </label>
  ),
  {
    Group: ({ value, onChange, children, options }: AnyProps) => (
      <div className="inline-flex flex-wrap gap-2" onChange={onChange}>
        {options ? options.map((o: any) => <Radio key={o.value ?? o} value={o.value ?? o} checked={value === (o.value ?? o)}>{o.label ?? o}</Radio>) : children}
      </div>
    ),
    Button: ({ value, children }: AnyProps) => <span className="rounded border border-slate-200 px-3 py-1 text-xs">{children}</span>,
  },
);

export const DatePicker = Object.assign(
  ({ value, onChange, placeholder, className = '', style }: {
    value?: any;
    onChange?: (date: any, dateString: string) => void;
    placeholder?: string;
    className?: string;
    style?: React.CSSProperties;
    [key: string]: any;
  }) => (
    <input
      type="date"
      value={typeof value === 'string' ? value : ''}
      onChange={(e) => onChange?.(e.target.value, e.target.value)}
      placeholder={placeholder}
      style={style}
      className={`w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm ${className}`}
    />
  ),
  {
    RangePicker: ({ onChange, className = '', style }: {
      onChange?: (dates: any, dateStrings: [string, string]) => void;
      className?: string;
      style?: React.CSSProperties;
      [key: string]: any;
    }) => (
      <div className={`inline-flex items-center gap-2 ${className}`} style={style}>
        <input type="date" onChange={(e) => onChange?.([e.target.value, ''], [e.target.value, ''])} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-sm" />
        <span className="text-slate-400">→</span>
        <input type="date" onChange={(e) => onChange?.(['', e.target.value], ['', e.target.value])} className="rounded-md border border-slate-200 bg-white px-2 py-1 text-sm" />
      </div>
    ),
  },
);

export function TimePicker({ value, onChange, placeholder, className = '', style }: {
  value?: any;
  onChange?: (time: any, timeString: string) => void;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  [key: string]: any;
}) {
  return (
    <input
      type="time"
      value={typeof value === 'string' ? value : ''}
      onChange={(e) => onChange?.(e.target.value, e.target.value)}
      placeholder={placeholder}
      style={style}
      className={`w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-sm ${className}`}
    />
  );
}

export const Descriptions = Object.assign(
  ({ title, children, column = 2, bordered, className = '' }: AnyProps) => (
    <div className={className}>
      {title && <div className="mb-2 font-semibold text-slate-900">{title}</div>}
      <div className={`grid gap-3 ${bordered ? 'rounded-md border border-slate-200 p-4' : ''}`} style={{ gridTemplateColumns: `repeat(${column}, minmax(0, 1fr))` }}>
        {children}
      </div>
    </div>
  ),
  {
    Item: ({ label, children, span }: AnyProps) => (
      <div style={span ? { gridColumn: `span ${span} / span ${span}` } : undefined}>
        <div className="text-xs text-slate-500">{label}</div>
        <div className="text-sm font-medium text-slate-900">{children ?? '—'}</div>
      </div>
    ),
  },
);

export const Steps = Object.assign(
  ({ current = 0, items, children, className = '' }: AnyProps) => (
    <div className={`flex flex-wrap items-center gap-4 ${className}`}>
      {items ? items.map((it: any, idx: number) => (
        <div key={idx} className={`flex items-center gap-2 text-sm ${idx <= current ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>
          <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${idx <= current ? 'bg-slate-900 text-white' : 'bg-slate-200'}`}>{idx + 1}</span>
          <span>{it.title}</span>
        </div>
      )) : children}
    </div>
  ),
  { Step: ({ title, description }: AnyProps) => <div className="text-sm">{title} {description}</div> },
);

export const Collapse = Object.assign(
  ({ children, items, className = '' }: AnyProps) => (
    <div className={`divide-y divide-slate-200 rounded-md border border-slate-200 ${className}`}>
      {items ? items.map((it: any) => <div key={it.key} className="p-3"><div className="font-medium">{it.label}</div><div className="mt-1 text-sm text-slate-600">{it.children}</div></div>) : children}
    </div>
  ),
  { Panel: ({ header, children }: AnyProps) => <div className="p-3"><div className="font-medium">{header}</div><div className="mt-1 text-sm">{children}</div></div> },
);

export const Timeline = Object.assign(
  ({ items, children, className = '' }: AnyProps) => (
    <div className={`space-y-3 border-l-2 border-slate-200 pl-4 ${className}`}>
      {items ? items.map((it: any, idx: number) => <div key={idx} className="text-sm">{it.children || it.label}</div>) : children}
    </div>
  ),
  { Item: ({ children }: AnyProps) => <div className="text-sm">{children}</div> },
);

export const Menu = Object.assign(
  ({ items = [], onClick, children, className = '' }: AnyProps) => (
    <div className={`rounded-md bg-white py-1 ${className}`}>
      {items.map((it: any) => (
        <button key={it.key} type="button" onClick={() => onClick?.({ key: it.key })} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-slate-100">
          {it.label}
        </button>
      ))}
      {children}
    </div>
  ),
  { Item: ({ children, onClick }: AnyProps) => <div onClick={onClick} className="cursor-pointer px-3 py-1.5 text-sm hover:bg-slate-100">{children}</div> },
);

export function Dropdown({ menu, overlay, children }: AnyProps) {
  return <div className="relative inline-block">{children}</div>;
}

export function Skeleton({ active, loading = true, children, paragraph }: AnyProps) {
  if (!loading && children) return <>{children}</>;
  return <div className="h-10 w-full animate-pulse rounded bg-slate-100" />;
}

export const Upload = Object.assign(
  ({ children, beforeUpload, onChange }: AnyProps) => (
    <label className="inline-flex cursor-pointer items-center">
      <input type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) { beforeUpload?.(f); onChange?.({ file: f, fileList: Array.from(e.target.files || []) }); } }} />
      {children}
    </label>
  ),
  { Dragger: ({ children }: AnyProps) => <div className="rounded-lg border-2 border-dashed border-slate-300 p-6 text-center">{children}</div> },
);

export function Transfer({ dataSource = [], targetKeys = [], render }: AnyProps) {
  return <div className="rounded-md border border-slate-200 p-3 text-sm text-slate-600">{dataSource.length} items ({targetKeys.length} selected)</div>;
}

export function Rate({ value = 0, onChange, disabled }: AnyProps) {
  return <span className="text-amber-500">{'★'.repeat(Math.round(value))}{'☆'.repeat(Math.max(0, 5 - Math.round(value)))}</span>;
}

export function Slider({ value, min = 0, max = 100, onChange }: {
  value?: number | [number, number];
  min?: number;
  max?: number;
  onChange?: (val: any) => void;
  [key: string]: any;
}) {
  const numVal = Array.isArray(value) ? value[0] : (value ?? 0);
  return <input type="range" min={min} max={max} value={numVal} onChange={(e) => onChange?.(Number(e.target.value))} className="w-full" />;
}

export function Result({ status, title, subTitle, extra }: AnyProps) {
  return (
    <div className="py-8 text-center">
      <div className="text-lg font-semibold text-slate-900">{title}</div>
      {subTitle && <div className="mt-1 text-sm text-slate-500">{subTitle}</div>}
      {extra && <div className="mt-4">{extra}</div>}
    </div>
  );
}

export function Pagination({ current = 1, total = 0, pageSize = 10, onChange }: PaginationConfig) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center gap-2 text-xs text-slate-600">
      <Button size="small" disabled={current <= 1} onClick={() => onChange?.(current - 1, pageSize)}>Prev</Button>
      <span>Page {current} / {pages}</span>
      <Button size="small" disabled={current >= pages} onClick={() => onChange?.(current + 1, pageSize)}>Next</Button>
    </div>
  );
}

export function Breadcrumb({ items = [], children }: AnyProps) {
  return <nav className="flex items-center gap-2 text-xs text-slate-500">{items.map((i: any, idx: number) => <span key={idx}>{i.title}</span>)}{children}</nav>;
}

export function Tree({ treeData = [] }: AnyProps) {
  return <div className="text-sm text-slate-700">{treeData.length} nodes</div>;
}

export function Calendar({ className = '', onSelect }: AnyProps) {
  return (
    <div className={`rounded-md border border-slate-200 bg-white p-3 ${className}`}>
      <input type="date" onChange={(e) => onSelect?.(e.target.value)} className="rounded border border-slate-200 px-2 py-1 text-sm" />
    </div>
  );
}

export function Image({ src, alt = '', width, height, className = '', style }: AnyProps) {
  return <img src={src} alt={alt} width={width} height={height} className={className} style={style} />;
}

export const Grid = {
  useBreakpoint: () => ({ xs: true, sm: true, md: true, lg: true, xl: true, xxl: true }),
};

export const message = {
  success: (msg: any) => console.info('[message.success]', msg),
  error: (msg: any) => console.error('[message.error]', msg),
  warning: (msg: any) => console.warn('[message.warning]', msg),
  info: (msg: any) => console.info('[message.info]', msg),
  loading: (msg: any) => console.info('[message.loading]', msg),
};

export const notification = {
  success: (opts: any) => console.info('[notification.success]', opts),
  error: (opts: any) => console.error('[notification.error]', opts),
  warning: (opts: any) => console.warn('[notification.warning]', opts),
  info: (opts: any) => console.info('[notification.info]', opts),
};

export const TabPane = ({ children }: { children?: React.ReactNode; tab?: React.ReactNode; icon?: React.ReactNode; key?: string; className?: string; [key: string]: any }) => <>{children}</>;
