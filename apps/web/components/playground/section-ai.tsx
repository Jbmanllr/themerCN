"use client"

import {
  CheckIcon,
  CircleAlertIcon,
  FileCodeIcon,
  FileTextIcon,
  ImageIcon,
  RotateCcwIcon,
  SendHorizontalIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react"
import { useState, type FormEvent } from "react"

import { ComponentSlot } from "@/components/playground/component-slot"
import { CardSurface } from "@/components/primitives/card-surface"
import { Well } from "@/components/primitives/well"
import type { PlaygroundFilterResult } from "@/lib/design-system"
import {
  CODE_DIFF_SNIPPET,
  INITIAL_AI_ATTACHMENTS,
  INITIAL_AI_MESSAGES,
  INITIAL_AI_TRACE_STEPS,
  QUESTIONNAIRE_STEPS,
  answerDesignQuery,
  formatRolloutSummary,
  retryAttachment,
  type AiAttachmentItem,
  type AiMessageEntry,
} from "@/lib/playground-assistant"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert"
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@workspace/ui/components/attachment"
import { Avatar, AvatarFallback } from "@workspace/ui/components/avatar"
import { Badge } from "@workspace/ui/components/badge"
import {
  Bubble,
  BubbleContent,
  BubbleGroup,
  BubbleReactions,
} from "@workspace/ui/components/bubble"
import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockFooter,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@workspace/ui/components/code-block"
import { Input } from "@workspace/ui/components/input"
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker"
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageFooter,
  MessageGroup,
  MessageHeader,
} from "@workspace/ui/components/message"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller"
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireDescription,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireNext,
  QuestionnairePrevious,
  QuestionnaireProgress,
  QuestionnaireSkip,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@workspace/ui/components/questionnaire"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@workspace/ui/components/trace"

const BUBBLE_VARIANTS = [
  "default",
  "secondary",
  "muted",
  "tinted",
  "outline",
  "ghost",
  "destructive",
] as const

export function SectionAi({ filter }: { filter: PlaygroundFilterResult }) {
  const [messages, setMessages] = useState<AiMessageEntry[]>(() => [
    ...INITIAL_AI_MESSAGES,
  ])
  const [draft, setDraft] = useState("")
  const [attachments, setAttachments] = useState<AiAttachmentItem[]>(() => [
    ...INITIAL_AI_ATTACHMENTS,
  ])
  const [submittedPlan, setSubmittedPlan] = useState<string | null>(null)
  const [questionnaireKey, setQuestionnaireKey] = useState(0)

  const handleSend = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed) return

    const reply = answerDesignQuery(trimmed)
    const nextIndex = messages.length + 1
    setMessages((prev) => [
      ...prev,
      {
        id: `user-${nextIndex}`,
        role: "user",
        author: "Design Engineer",
        timestamp: "Just now",
        text: trimmed,
      },
      {
        id: `assistant-${nextIndex}`,
        role: "assistant",
        author: "Design System Assistant",
        timestamp: "Just now",
        text: reply.text,
      },
    ])
    setDraft("")
  }

  const handleQuestionnaireSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const framing = String(formData.get("framing") ?? "sleeve")
    const families = formData.getAll("families").map(String)
    const releaseTag = String(formData.get("releaseTag") ?? "v2.4.0").trim()
    if (!releaseTag) return
    setSubmittedPlan(
      formatRolloutSummary({
        framing,
        families,
        releaseTag,
      })
    )
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <Card>
        <CardSurface>
          <CardHeader>
            <CardTitle>Design System Assistant · Live Thread</CardTitle>
            <CardDescription>
              Scroll up for the spring MessageScrollerButton, expand Trace
              steps, retry the failed Attachment, copy the diff CodeBlock, or
              send a prompt below.
            </CardDescription>
            <CardAction>
              <Badge variant="secondary">8/8 AI primitives</Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ComponentSlot
              slug="message-scroller"
              descendantSlugs={[
                "marker",
                "message",
                "trace",
                "attachment",
                "code-block",
              ]}
              filter={filter}
            >
              <MessageScrollerProvider defaultScrollPosition="end">
                <div className="relative h-96 overflow-hidden rounded-2xl border border-border">
                  <MessageScroller>
                    <MessageScrollerViewport
                      aria-label="Design System Assistant conversation"
                      tabIndex={0}
                    >
                      <MessageScrollerContent className="gap-4 p-4">
                        <MessageScrollerItem>
                          <ComponentSlot slug="marker" filter={filter}>
                            <Marker variant="separator">
                              <MarkerContent>
                                Today · Release Audit Session #42
                              </MarkerContent>
                            </Marker>
                          </ComponentSlot>
                        </MessageScrollerItem>

                        <MessageScrollerItem>
                          <ComponentSlot
                            slug="message"
                            descendantSlugs={[
                              "trace",
                              "attachment",
                              "bubble",
                              "code-block",
                            ]}
                            filter={filter}
                          >
                            <MessageGroup>
                              {messages.map((entry) => (
                                <Message
                                  key={entry.id}
                                  align={
                                    entry.role === "user" ? "end" : "start"
                                  }
                                >
                                  <MessageAvatar>
                                    <Avatar size="sm">
                                      <AvatarFallback>
                                        {entry.role === "user" ? "DE" : "AI"}
                                      </AvatarFallback>
                                    </Avatar>
                                  </MessageAvatar>
                                  <MessageContent>
                                    <MessageHeader>
                                      {entry.author}
                                    </MessageHeader>

                                    {entry.showTrace && (
                                      <ComponentSlot
                                        slug="trace"
                                        filter={filter}
                                      >
                                        <Well size="sm">
                                          <Trace>
                                            {INITIAL_AI_TRACE_STEPS.map(
                                              (step, index) => (
                                                <TraceCollapsible
                                                  key={step.id}
                                                  defaultOpen={index === 0}
                                                >
                                                  <TraceCollapsibleTrigger>
                                                    <TraceLine
                                                      status={
                                                        step.status === "done"
                                                          ? undefined
                                                          : step.status
                                                      }
                                                    >
                                                      <TraceIcon>
                                                        {step.status ===
                                                        "done" ? (
                                                          <CheckIcon />
                                                        ) : step.status ===
                                                          "running" ? (
                                                          <Spinner />
                                                        ) : (
                                                          <XIcon />
                                                        )}
                                                      </TraceIcon>
                                                      <TraceTitle>
                                                        {step.title}
                                                      </TraceTitle>
                                                      <TraceDescription>
                                                        {step.meta}
                                                      </TraceDescription>
                                                    </TraceLine>
                                                  </TraceCollapsibleTrigger>
                                                  <TraceCollapsibleContent>
                                                    {step.detail}
                                                  </TraceCollapsibleContent>
                                                </TraceCollapsible>
                                              )
                                            )}
                                          </Trace>
                                        </Well>
                                      </ComponentSlot>
                                    )}

                                    {entry.showAttachments && (
                                      <ComponentSlot
                                        slug="attachment"
                                        filter={filter}
                                      >
                                        <AttachmentGroup>
                                          {attachments.map((item) => (
                                            <Attachment
                                              key={item.id}
                                              state={item.state}
                                              orientation={item.orientation}
                                            >
                                              <AttachmentMedia>
                                                {item.state === "uploading" ? (
                                                  <Spinner />
                                                ) : item.state === "error" ? (
                                                  <ImageIcon />
                                                ) : (
                                                  <FileTextIcon />
                                                )}
                                              </AttachmentMedia>
                                              <AttachmentContent>
                                                <AttachmentTitle>
                                                  {item.title}
                                                </AttachmentTitle>
                                                <AttachmentDescription>
                                                  {item.description}
                                                </AttachmentDescription>
                                              </AttachmentContent>
                                              {item.state === "error" && (
                                                <AttachmentActions>
                                                  <AttachmentAction
                                                    aria-label={`Retry ${item.title}`}
                                                    onClick={() =>
                                                      setAttachments((prev) =>
                                                        retryAttachment(
                                                          prev,
                                                          item.id
                                                        )
                                                      )
                                                    }
                                                  >
                                                    <RotateCcwIcon />
                                                  </AttachmentAction>
                                                </AttachmentActions>
                                              )}
                                            </Attachment>
                                          ))}
                                        </AttachmentGroup>
                                      </ComponentSlot>
                                    )}

                                    <Bubble
                                      align={
                                        entry.role === "user" ? "end" : "start"
                                      }
                                      variant={
                                        entry.role === "user"
                                          ? "default"
                                          : "muted"
                                      }
                                    >
                                      <BubbleContent>
                                        {entry.text}
                                      </BubbleContent>
                                      {entry.reaction && (
                                        <BubbleReactions>
                                          <span>
                                            {entry.reaction.label}{" "}
                                            <span className="tabular-nums">
                                              {entry.reaction.count}
                                            </span>
                                          </span>
                                        </BubbleReactions>
                                      )}
                                    </Bubble>

                                    {entry.showCodeDiff && (
                                      <ComponentSlot
                                        slug="code-block"
                                        filter={filter}
                                      >
                                        <CodeBlock size="sm">
                                          <CodeBlockHeader>
                                            <CodeBlockTitle>
                                              <FileCodeIcon />
                                              release-card.tsx
                                            </CodeBlockTitle>
                                            <CodeBlockActions>
                                              <CodeBlockCopyButton
                                                value={CODE_DIFF_SNIPPET}
                                              />
                                            </CodeBlockActions>
                                          </CodeBlockHeader>
                                          <CodeBlockContent lineNumbers>
                                            <CodeBlockLine>
                                              {`<Card data-ui-framing="sleeve">`}
                                            </CodeBlockLine>
                                            <CodeBlockLine variant="removed">
                                              {`  <CardHeader>...</CardHeader>`}
                                            </CodeBlockLine>
                                            <CodeBlockLine variant="added">
                                              {`  <CardSurface>`}
                                            </CodeBlockLine>
                                            <CodeBlockLine variant="highlighted">
                                              {`    <CardHeader><CardTitle>Release v2.4</CardTitle></CardHeader>`}
                                            </CodeBlockLine>
                                            <CodeBlockLine variant="added">
                                              {`  </CardSurface>`}
                                            </CodeBlockLine>
                                            <CodeBlockLine>
                                              {`  <CardFooter>0 !important</CardFooter>`}
                                            </CodeBlockLine>
                                            <CodeBlockLine>{`</Card>`}</CodeBlockLine>
                                          </CodeBlockContent>
                                          <CodeBlockFooter>
                                            <span>+2 −1 lines</span>
                                            <span>UTF-8</span>
                                          </CodeBlockFooter>
                                        </CodeBlock>
                                      </ComponentSlot>
                                    )}

                                    <MessageFooter>
                                      {entry.timestamp}
                                    </MessageFooter>
                                  </MessageContent>
                                </Message>
                              ))}
                            </MessageGroup>
                          </ComponentSlot>
                        </MessageScrollerItem>
                      </MessageScrollerContent>
                    </MessageScrollerViewport>
                    <MessageScrollerButton />
                  </MessageScroller>
                </div>
              </MessageScrollerProvider>
            </ComponentSlot>
          </CardContent>
        </CardSurface>
        <CardFooter>
          <form onSubmit={handleSend} className="flex w-full gap-2">
            <Input
              aria-label="Ask Design System Assistant"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Ask about WCAG contrast, sleeve framing, or registry export…"
              className="flex-1"
            />
            <Button type="submit">
              <SendHorizontalIcon data-icon="inline-start" />
              Send
            </Button>
          </form>
        </CardFooter>
      </Card>

      <div className="flex flex-col gap-6">
        <ComponentSlot slug="questionnaire" filter={filter}>
          <Card>
            <CardSurface>
              <CardHeader>
                <CardTitle>Agent Clarification · Questionnaire</CardTitle>
                <CardDescription>
                  3-step interactive Questionnaire with radio, checkbox,
                  shortcut keys, and validated input.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {submittedPlan ? (
                  <div className="flex flex-col gap-3">
                    <Alert>
                      <CheckIcon />
                      <AlertTitle>Rollout plan locked</AlertTitle>
                      <AlertDescription>{submittedPlan}</AlertDescription>
                    </Alert>
                    <div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSubmittedPlan(null)
                          setQuestionnaireKey((prev) => prev + 1)
                        }}
                      >
                        Edit responses
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Questionnaire
                    key={questionnaireKey}
                    aria-label="Theme rollout questionnaire"
                    shortcuts="letters"
                    onSubmit={handleQuestionnaireSubmit}
                  >
                    <QuestionnaireProgress />
                    {QUESTIONNAIRE_STEPS.map((step) => (
                      <QuestionnaireItem
                        key={step.name}
                        name={step.name}
                        multiple={step.kind === "checkbox"}
                        required={step.kind === "input"}
                      >
                        <QuestionnaireTitle>{step.title}</QuestionnaireTitle>
                        <QuestionnaireDescription>
                          {step.description}
                        </QuestionnaireDescription>
                        {step.kind === "input" ? (
                          <>
                            <QuestionnaireInput
                              aria-label={step.title}
                              placeholder={step.placeholder}
                            />
                            <QuestionnaireError />
                          </>
                        ) : (
                          <QuestionnaireChoices>
                            {step.options.map((opt) => (
                              <QuestionnaireChoice
                                key={opt.value}
                                value={opt.value}
                              >
                                <span>{opt.label}</span>
                                <QuestionnaireChoiceDescription>
                                  {opt.description}
                                </QuestionnaireChoiceDescription>
                              </QuestionnaireChoice>
                            ))}
                          </QuestionnaireChoices>
                        )}
                      </QuestionnaireItem>
                    ))}
                    <QuestionnaireActions>
                      <QuestionnairePrevious />
                      <QuestionnaireSkip />
                      <QuestionnaireNext />
                      <QuestionnaireSubmit>Submit plan</QuestionnaireSubmit>
                    </QuestionnaireActions>
                  </Questionnaire>
                )}
              </CardContent>
            </CardSurface>
            <CardFooter className="justify-between">
              <span className="text-xs text-muted-foreground">
                Keyboard shortcuts active (A/B/C · 1/2/3)
              </span>
              <Badge variant="outline">Agent ready</Badge>
            </CardFooter>
          </Card>
        </ComponentSlot>

        <Card>
          <CardSurface>
            <CardHeader>
              <CardTitle>
                Bubble Variants, Marker &amp; Destructive CodeBlock
              </CardTitle>
              <CardDescription>
                Proves all 7 Bubble CVA variants and Law 2 contradiction
                diagnostics across conversation and data families.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <ComponentSlot slug="bubble" filter={filter}>
                <div className="flex flex-col gap-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    All 7 Bubble CVA variants
                  </p>
                  <BubbleGroup className="flex-row flex-wrap items-center">
                    {BUBBLE_VARIANTS.map((variant) => (
                      <Bubble key={variant} variant={variant}>
                        <BubbleContent>{variant}</BubbleContent>
                      </Bubble>
                    ))}
                  </BubbleGroup>
                </div>
              </ComponentSlot>

              <Marker variant="border">
                <MarkerIcon>
                  <SparklesIcon />
                </MarkerIcon>
                <MarkerContent>
                  Guardrails Law 2 audit trace (variant=&quot;border&quot;)
                </MarkerContent>
              </Marker>

              <CodeBlock variant="destructive" size="sm">
                <CodeBlockHeader>
                  <CodeBlockTitle>
                    <CircleAlertIcon />
                    Law 2 Check · graphic + liquid-glass
                  </CodeBlockTitle>
                  <Badge variant="outline">Blocked</Badge>
                </CodeBlockHeader>
                <CodeBlockContent>
                  {`ERROR: material="liquid-glass" cannot pair with elevation="hard".\nHarmonize patch: reset material -> "opaque" (W 5.5 -> 4.0)`}
                </CodeBlockContent>
              </CodeBlock>
            </CardContent>
          </CardSurface>
        </Card>
      </div>
    </div>
  )
}
