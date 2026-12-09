"use client"

import { MailIcon, SearchIcon } from "lucide-react"
import { useId, useState } from "react"

import { useCanvasLayout } from "@/components/playground/canvas-layout-context"
import { ComponentSlot } from "@/components/playground/component-slot"
import type { PlaygroundFilterResult } from "@/lib/design-system"
import { Badge } from "@workspace/ui/components/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Checkbox } from "@workspace/ui/components/checkbox"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@workspace/ui/components/combobox"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@workspace/ui/components/field"
import { Input } from "@workspace/ui/components/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@workspace/ui/components/input-group"
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@workspace/ui/components/input-otp"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import {
  RadioGroup,
  RadioGroupItem,
} from "@workspace/ui/components/radio-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Separator } from "@workspace/ui/components/separator"
import { Slider } from "@workspace/ui/components/slider"
import { Switch } from "@workspace/ui/components/switch"
import { Textarea } from "@workspace/ui/components/textarea"
import { cn } from "@workspace/ui/lib/utils"

const FIELD_FILLS = [
  { id: "outlined", label: "Outlined", sample: "Outlined field" },
  { id: "filled", label: "Filled", sample: "Filled field" },
  { id: "underlined", label: "Underlined", sample: "Underlined field" },
  { id: "ghost", label: "Ghost", sample: "Ghost field" },
] as const

const PRESET_ITEMS = [
  { label: "Clean (Hairline)", value: "clean" },
  { label: "Classic (Nested)", value: "classic" },
  { label: "Editorial (Outboard)", value: "editorial" },
  { label: "Cockpit (Technical)", value: "cockpit" },
  { label: "Luminous (Glazed)", value: "luminous" },
  { label: "Tactile (Molded)", value: "tactile" },
  { label: "Ink (Graphic)", value: "ink" },
]

const FONT_FAMILIES = [
  "Inter",
  "Source Serif 4",
  "Geist Mono",
  "Newsreader",
  "JetBrains Mono",
  "Nunito",
] as const

export function SectionForms({ filter }: { filter: PlaygroundFilterResult }) {
  const id = useId()
  const { gridGapClass, resolveCols } = useCanvasLayout()
  const [apcaTarget, setApcaTarget] = useState<number[]>([75])
  const [policyEmail, setPolicyEmail] = useState("invalid-email")
  const [otpValue, setOtpValue] = useState("240")
  const isEmailInvalid = !policyEmail.includes("@")

  return (
    <div className={cn("flex min-w-0 flex-col", gridGapClass)}>
      <div
        className={cn(
          "grid",
          gridGapClass,
          resolveCols("grid-cols-[minmax(0,1fr)] lg:grid-cols-2")
        )}
      >
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Text Inputs, Field Fills &amp; States</CardTitle>
            <CardDescription>
              Compare all four local field fill treatments alongside live
              validation, multi-line textareas, and pinned field states.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-col gap-2.5">
              <p className="text-xs font-medium text-muted-foreground">
                Field fill treatments
              </p>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
                {FIELD_FILLS.map((fill) => (
                  <div
                    key={fill.id}
                    data-ui-field-fill={fill.id}
                    className="flex flex-col gap-1.5"
                  >
                    <Label htmlFor={`${id}-fill-${fill.id}`}>
                      {fill.label}
                    </Label>
                    <Input
                      id={`${id}-fill-${fill.id}`}
                      defaultValue={fill.sample}
                    />
                  </div>
                ))}
              </div>
            </div>

            <Separator />

            <div className="flex flex-col gap-2.5">
              <p className="text-xs font-medium text-muted-foreground">
                Live validation &amp; multi-line
              </p>
              <ComponentSlot
                slug="field"
                descendantSlugs={["label", "input", "textarea"]}
                filter={filter}
              >
                <FieldGroup>
                  <ComponentSlot
                    slug="label"
                    descendantSlugs={["input"]}
                    filter={filter}
                  >
                    <ComponentSlot slug="input" filter={filter}>
                      <Field data-invalid={isEmailInvalid || undefined}>
                        <FieldLabel htmlFor={`${id}-policy-email`}>
                          Guardrails notification email
                        </FieldLabel>
                        <Input
                          id={`${id}-policy-email`}
                          type="email"
                          value={policyEmail}
                          onChange={(event) =>
                            setPolicyEmail(event.target.value)
                          }
                          aria-invalid={isEmailInvalid}
                        />
                        {isEmailInvalid ? (
                          <FieldError>
                            Enter a valid email address with an @ domain.
                          </FieldError>
                        ) : (
                          <FieldDescription>
                            Receives contrast audit summaries on release.
                          </FieldDescription>
                        )}
                      </Field>
                    </ComponentSlot>
                  </ComponentSlot>

                  <ComponentSlot slug="textarea" filter={filter}>
                    <Field>
                      <FieldLabel htmlFor={`${id}-release-notes`}>
                        Release notes
                      </FieldLabel>
                      <Textarea
                        id={`${id}-release-notes`}
                        defaultValue="Even when Control Shape switches to pill, multi-line fields cap their corner radius at 16px so paragraphs stay comfortable to read."
                      />
                      <FieldDescription>
                        Compare corner radius with buttons when Control Shape is
                        set to pill.
                      </FieldDescription>
                    </Field>
                  </ComponentSlot>
                </FieldGroup>
              </ComponentSlot>
            </div>

            <Separator />

            <div className="flex flex-col gap-2.5">
              <p className="text-xs font-medium text-muted-foreground">
                Field states
              </p>
              <div
                data-static-state-strip=""
                className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-3"
              >
                <Input
                  aria-label="Default state input"
                  defaultValue="Default"
                />
                <Input
                  aria-label="Hover state input"
                  defaultValue="Hover"
                  data-static-state="hover"
                />
                <Input
                  aria-label="Focus state input"
                  defaultValue="Focus"
                  data-static-state="focus"
                  data-focus-visible=""
                />
                <Input
                  aria-label="Active state input"
                  defaultValue="Active"
                  data-static-state="active"
                />
                <Input
                  aria-label="Invalid state input"
                  defaultValue="Invalid"
                  aria-invalid
                />
                <Input
                  aria-label="Disabled state input"
                  defaultValue="Disabled"
                  disabled
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Pickers, OTP &amp; Selection Controls</CardTitle>
            <CardDescription>
              Input groups, one-time codes, selects, comboboxes, checkboxes,
              radio groups, switches, and range sliders.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <ComponentSlot slug="input-group" filter={filter}>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
                <InputGroup>
                  <InputGroupAddon>
                    <SearchIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    aria-label="Search token keys"
                    placeholder="Search tokens…"
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton>Go</InputGroupButton>
                  </InputGroupAddon>
                </InputGroup>

                <InputGroup>
                  <InputGroupAddon>
                    <MailIcon />
                  </InputGroupAddon>
                  <InputGroupInput
                    aria-label="Registry namespace"
                    defaultValue="themercn"
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupText>.json</InputGroupText>
                  </InputGroupAddon>
                </InputGroup>
              </div>
            </ComponentSlot>

            <ComponentSlot slug="input-otp" filter={filter}>
              <Field>
                <FieldLabel>Two-factor verification code</FieldLabel>
                <InputOTP
                  maxLength={6}
                  value={otpValue}
                  onChange={setOtpValue}
                  aria-label="Verification code"
                >
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                  </InputOTPGroup>
                  <InputOTPSeparator />
                  <InputOTPGroup>
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </Field>
            </ComponentSlot>

            <Separator />

            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-3">
              <ComponentSlot slug="select" filter={filter}>
                <Field>
                  <FieldLabel>Preset select</FieldLabel>
                  <Select items={PRESET_ITEMS} defaultValue="clean">
                    <SelectTrigger
                      aria-label="Flagship preset"
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {PRESET_ITEMS.map((item) => (
                          <SelectItem key={item.value} value={item.value}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </ComponentSlot>

              <ComponentSlot slug="native-select" filter={filter}>
                <Field>
                  <FieldLabel htmlFor={`${id}-export-fmt`}>
                    Color format
                  </FieldLabel>
                  <NativeSelect
                    id={`${id}-export-fmt`}
                    defaultValue="oklch"
                    className="w-full"
                  >
                    <NativeSelectOption value="oklch">OKLCH</NativeSelectOption>
                    <NativeSelectOption value="hex">Hex</NativeSelectOption>
                    <NativeSelectOption value="rgb">RGB</NativeSelectOption>
                    <NativeSelectOption value="hsl">HSL</NativeSelectOption>
                  </NativeSelect>
                </Field>
              </ComponentSlot>

              <ComponentSlot slug="combobox" filter={filter}>
                <Field>
                  <FieldLabel>Font family</FieldLabel>
                  <Combobox items={FONT_FAMILIES} defaultValue="Inter">
                    <ComboboxInput
                      aria-label="Font family"
                      placeholder="Pick a font…"
                    />
                    <ComboboxContent>
                      <ComboboxEmpty>No matching font.</ComboboxEmpty>
                      <ComboboxList>
                        {(item: string) => (
                          <ComboboxItem key={item} value={item}>
                            {item}
                          </ComboboxItem>
                        )}
                      </ComboboxList>
                    </ComboboxContent>
                  </Combobox>
                </Field>
              </ComponentSlot>
            </div>

            <Separator />

            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
              <ComponentSlot slug="checkbox" filter={filter}>
                <FieldSet>
                  <FieldLegend variant="label">Checkboxes</FieldLegend>
                  <FieldGroup>
                    <Field orientation="horizontal">
                      <Checkbox id={`${id}-cb-a11y`} defaultChecked />
                      <FieldLabel htmlFor={`${id}-cb-a11y`}>
                        Include accessibility media rules
                      </FieldLabel>
                    </Field>
                    <Field orientation="horizontal">
                      <Checkbox id={`${id}-cb-indet`} indeterminate />
                      <FieldLabel htmlFor={`${id}-cb-indet`}>
                        Partial Family Overrides
                      </FieldLabel>
                    </Field>
                    <Field orientation="horizontal" data-disabled>
                      <Checkbox id={`${id}-cb-locked`} disabled />
                      <FieldLabel htmlFor={`${id}-cb-locked`}>
                        Legacy Tailwind v3 (retired)
                      </FieldLabel>
                    </Field>
                  </FieldGroup>
                </FieldSet>
              </ComponentSlot>

              <ComponentSlot slug="radio-group" filter={filter}>
                <FieldSet>
                  <FieldLegend variant="label">Export format</FieldLegend>
                  <RadioGroup defaultValue="full" aria-label="Export mode">
                    <Field orientation="horizontal">
                      <RadioGroupItem value="full" id={`${id}-rg-full`} />
                      <FieldLabel htmlFor={`${id}-rg-full`}>
                        Full standalone globals.css
                      </FieldLabel>
                    </Field>
                    <Field orientation="horizontal">
                      <RadioGroupItem value="minimal" id={`${id}-rg-minimal`} />
                      <FieldLabel htmlFor={`${id}-rg-minimal`}>
                        Minimal diff against shadcn v4
                      </FieldLabel>
                    </Field>
                    <Field orientation="horizontal">
                      <RadioGroupItem
                        value="registry"
                        id={`${id}-rg-registry`}
                      />
                      <FieldLabel htmlFor={`${id}-rg-registry`}>
                        shadcn registry-item.json
                      </FieldLabel>
                    </Field>
                  </RadioGroup>
                </FieldSet>
              </ComponentSlot>
            </div>

            <Separator />

            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
              <ComponentSlot slug="switch" filter={filter}>
                <FieldGroup>
                  <Field orientation="horizontal">
                    <Switch id={`${id}-sw-concentric`} defaultChecked />
                    <FieldContent>
                      <FieldLabel htmlFor={`${id}-sw-concentric`}>
                        Concentric inner radii
                      </FieldLabel>
                      <FieldDescription>
                        Derives inner corner radius from outer radius and
                        container padding.
                      </FieldDescription>
                    </FieldContent>
                  </Field>
                  <Field orientation="horizontal" data-disabled>
                    <Switch id={`${id}-sw-disabled`} disabled />
                    <FieldContent>
                      <FieldLabel htmlFor={`${id}-sw-disabled`}>
                        Locked preference
                      </FieldLabel>
                    </FieldContent>
                  </Field>
                </FieldGroup>
              </ComponentSlot>

              <ComponentSlot slug="slider" filter={filter}>
                <Field>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel>Target APCA contrast</FieldLabel>
                    <Badge variant="secondary">
                      <span className="tabular-nums">Lc {apcaTarget[0]}</span>
                    </Badge>
                  </div>
                  <Slider
                    value={apcaTarget}
                    onValueChange={(value) =>
                      setApcaTarget(Array.isArray(value) ? [...value] : [value])
                    }
                    min={45}
                    max={105}
                    step={5}
                    aria-label="Target APCA Lc"
                  />
                  <FieldDescription>
                    75 Lc aligns with comfortable body text legibility.
                  </FieldDescription>
                </Field>
              </ComponentSlot>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
