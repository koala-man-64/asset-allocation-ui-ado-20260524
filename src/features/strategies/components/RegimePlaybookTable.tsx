import { Plus, Trash2 } from 'lucide-react';
import { InlineFieldHelp } from '@/app/components/common/FieldHelp';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { Checkbox } from '@/app/components/ui/checkbox';
import { Input } from '@/app/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/app/components/ui/table';
import {
  REGIME_CODE_OPTIONS,
  formatRegimeCode
} from '@/features/configurations/lib/regimeGate';
import { buildDefaultStrategyRegimeGatePlan } from '@/features/strategies/lib/strategyDraft';
import type { RegimeCode, StrategyRegimeGatePlan } from '@/types/strategy';

interface RegimePlaybookTableProps {
  gates?: Record<string, StrategyRegimeGatePlan> | null;
  onChange: (gates: Record<string, StrategyRegimeGatePlan>) => void;
}

type PredicateListName = 'requiredRegimes' | 'blockedRegimes';

function nextGateName(gates: Record<string, StrategyRegimeGatePlan>): string {
  let index = Object.keys(gates).length + 1;
  while (gates[`gate-${index}`]) {
    index += 1;
  }
  return `gate-${index}`;
}

function updateGate(
  gates: Record<string, StrategyRegimeGatePlan>,
  gateName: string,
  updater: (gate: StrategyRegimeGatePlan) => StrategyRegimeGatePlan
) {
  return {
    ...gates,
    [gateName]: updater(gates[gateName] || buildDefaultStrategyRegimeGatePlan())
  };
}

function toggleRegime(
  values: RegimeCode[],
  regimeCode: RegimeCode,
  checked: boolean
): RegimeCode[] {
  return checked
    ? Array.from(new Set([...values, regimeCode]))
    : values.filter((value) => value !== regimeCode);
}

function RegimeChecklist({
  label,
  values,
  onToggle
}: {
  label: string;
  values: RegimeCode[];
  onToggle: (regimeCode: RegimeCode, checked: boolean) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="text-[10px] font-black uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </div>
      <div className="grid gap-1 sm:grid-cols-2">
        {REGIME_CODE_OPTIONS.map((option) => (
          <label
            key={option.value}
            className="flex items-center gap-2 rounded-md border border-border/60 bg-background/60 px-2 py-1.5 text-xs"
          >
            <Checkbox
              checked={values.includes(option.value)}
              onCheckedChange={(checked) => onToggle(option.value, checked === true)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function summarizeRegimes(values: RegimeCode[]): string {
  return values.length ? values.map(formatRegimeCode).join(', ') : 'None';
}

export function RegimePlaybookTable({ gates, onChange }: RegimePlaybookTableProps) {
  const normalizedGates = gates || {};
  const gateEntries = Object.entries(normalizedGates);

  const setGate = (
    gateName: string,
    updater: (gate: StrategyRegimeGatePlan) => StrategyRegimeGatePlan
  ) => onChange(updateGate(normalizedGates, gateName, updater));

  const renameGate = (oldName: string, nextName: string) => {
    const trimmedName = nextName.trim();
    if (!trimmedName || trimmedName === oldName || normalizedGates[trimmedName]) {
      return;
    }

    const { [oldName]: gate, ...rest } = normalizedGates;
    onChange({ ...rest, [trimmedName]: gate });
  };

  const setPredicateList = (
    gateName: string,
    listName: PredicateListName,
    regimeCode: RegimeCode,
    checked: boolean
  ) => {
    const oppositeListName: PredicateListName =
      listName === 'requiredRegimes' ? 'blockedRegimes' : 'requiredRegimes';

    setGate(gateName, (gate) => ({
      ...gate,
      when: {
        ...gate.when,
        [listName]: toggleRegime(gate.when[listName], regimeCode, checked),
        [oppositeListName]: checked
          ? gate.when[oppositeListName].filter((value) => value !== regimeCode)
          : gate.when[oppositeListName]
      }
    }));
  };

  const addGate = () => {
    const gateName = nextGateName(normalizedGates);
    onChange({
      ...normalizedGates,
      [gateName]: buildDefaultStrategyRegimeGatePlan()
    });
  };

  return (
    <div className="space-y-3 rounded-[1.5rem] border border-mcm-walnut/20 bg-mcm-cream/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <InlineFieldHelp
            label="Regime Playbook"
            tooltip="Strategy-level weighted routing gates. Each gate evaluates a regime predicate and routes weight to one or more strategy references."
          />
          <p className="mt-1 text-sm text-muted-foreground">
            Key each gate by desk name, then set predicate regimes and weighted strategy routes.
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addGate}>
          <Plus className="h-4 w-4" />
          Add Gate
        </Button>
      </div>

      {gateEntries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-mcm-walnut/35 bg-mcm-paper/70 p-3 text-sm text-muted-foreground">
          No regime playbook gates configured. Add a gate when this strategy should route capital
          by regime.
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Gate</TableHead>
              <TableHead>Predicate</TableHead>
              <TableHead>Allocations</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {gateEntries.map(([gateName, gate]) => (
              <TableRow key={gateName}>
                <TableCell className="min-w-[13rem] align-top">
                  <Input
                    aria-label={`${gateName} gate name`}
                    defaultValue={gateName}
                    onBlur={(event) => renameGate(gateName, event.target.value)}
                  />
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Badge variant="outline">
                      Required: {summarizeRegimes(gate.when.requiredRegimes)}
                    </Badge>
                    <Badge variant="outline">
                      Blocked: {summarizeRegimes(gate.when.blockedRegimes)}
                    </Badge>
                  </div>
                </TableCell>
                <TableCell className="min-w-[26rem] align-top">
                  <div className="space-y-3">
                    <RegimeChecklist
                      label="Required"
                      values={gate.when.requiredRegimes}
                      onToggle={(regimeCode, checked) =>
                        setPredicateList(gateName, 'requiredRegimes', regimeCode, checked)
                      }
                    />
                    <RegimeChecklist
                      label="Blocked"
                      values={gate.when.blockedRegimes}
                      onToggle={(regimeCode, checked) =>
                        setPredicateList(gateName, 'blockedRegimes', regimeCode, checked)
                      }
                    />
                    <div className="grid gap-2 sm:grid-cols-3">
                      {[
                        ['requireAllRequired', 'Require all required'],
                        ['honorModelHalt', 'Honor model halt'],
                        ['blockWhenUnclassified', 'Block unclassified']
                      ].map(([field, label]) => (
                        <label
                          key={field}
                          className="flex items-center gap-2 rounded-md border border-border/60 bg-background/60 px-2 py-1.5 text-xs"
                        >
                          <Checkbox
                            checked={Boolean(
                              gate.when[field as keyof StrategyRegimeGatePlan['when']]
                            )}
                            onCheckedChange={(checked) =>
                              setGate(gateName, (currentGate) => ({
                                ...currentGate,
                                when: {
                                  ...currentGate.when,
                                  [field]: checked === true
                                }
                              }))
                            }
                          />
                          <span>{label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="min-w-[24rem] align-top">
                  <div className="space-y-2">
                    {gate.allocations.map((allocation, allocationIndex) => (
                      <div
                        key={`${gateName}-${allocationIndex}`}
                        className="grid gap-2 rounded-md border border-border/60 bg-background/60 p-2 md:grid-cols-[minmax(0,1fr)_90px_90px_auto]"
                      >
                        <Input
                          aria-label={`${gateName} allocation ${allocationIndex + 1} strategy name`}
                          value={allocation.strategyRef.name}
                          placeholder="strategy-name"
                          onChange={(event) =>
                            setGate(gateName, (currentGate) => ({
                              ...currentGate,
                              allocations: currentGate.allocations.map((item, index) =>
                                index === allocationIndex
                                  ? {
                                      ...item,
                                      strategyRef: {
                                        ...item.strategyRef,
                                        name: event.target.value
                                      }
                                    }
                                  : item
                              )
                            }))
                          }
                        />
                        <Input
                          aria-label={`${gateName} allocation ${allocationIndex + 1} strategy version`}
                          type="number"
                          min={1}
                          step={1}
                          value={allocation.strategyRef.version}
                          onChange={(event) => {
                            const version = Number(event.target.value);
                            setGate(gateName, (currentGate) => ({
                              ...currentGate,
                              allocations: currentGate.allocations.map((item, index) =>
                                index === allocationIndex
                                  ? {
                                      ...item,
                                      strategyRef: {
                                        ...item.strategyRef,
                                        version:
                                          Number.isFinite(version) &&
                                          Number.isInteger(version) &&
                                          version > 0
                                            ? version
                                            : 1
                                      }
                                    }
                                  : item
                              )
                            }));
                          }}
                        />
                        <Input
                          aria-label={`${gateName} allocation ${allocationIndex + 1} weight`}
                          type="number"
                          min={0.01}
                          step="0.01"
                          value={allocation.weight}
                          onChange={(event) => {
                            const weight = Number(event.target.value);
                            setGate(gateName, (currentGate) => ({
                              ...currentGate,
                              allocations: currentGate.allocations.map((item, index) =>
                                index === allocationIndex
                                  ? {
                                      ...item,
                                      weight: Number.isFinite(weight) && weight > 0 ? weight : 1
                                    }
                                  : item
                              )
                            }));
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${gateName} allocation ${allocationIndex + 1}`}
                          disabled={gate.allocations.length === 1}
                          onClick={() =>
                            setGate(gateName, (currentGate) => ({
                              ...currentGate,
                              allocations: currentGate.allocations.filter(
                                (_, index) => index !== allocationIndex
                              )
                            }))
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setGate(gateName, (currentGate) => ({
                          ...currentGate,
                          allocations: [
                            ...currentGate.allocations,
                            buildDefaultStrategyRegimeGatePlan().allocations[0]
                          ]
                        }))
                      }
                    >
                      <Plus className="h-4 w-4" />
                      Add Allocation
                    </Button>
                  </div>
                </TableCell>
                <TableCell className="text-right align-top">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${gateName} gate`}
                    onClick={() => {
                      const { [gateName]: _removed, ...rest } = normalizedGates;
                      onChange(rest);
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
