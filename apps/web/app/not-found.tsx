import Link from "next/link"
import { ArrowLeftIcon, CompassIcon } from "lucide-react"

import { Badge } from "@workspace/ui/components/badge"
import { buttonVariants } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from "@workspace/ui/components/card"
import { cn } from "@workspace/ui/lib/utils"

export const metadata = { title: "Page not found" }

export default function NotFound() {
  return (
    <main
      id="main"
      className="flex min-h-svh items-center justify-center bg-background px-4 py-16 text-foreground"
    >
      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center">
          <Badge variant="secondary">HTTP 404</Badge>
          <h1 className="mt-2 font-heading text-3xl font-medium text-balance">
            Surface not found
          </h1>
          <CardDescription>
            This Playground route does not exist. All 62 components, 8 Container
            Framings, and 10 Local Primitives live together on the Curated
            Canvas.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <CompassIcon className="size-6" aria-hidden="true" />
          </div>
        </CardContent>
        <CardFooter className="justify-center">
          <Link href="/" className={cn(buttonVariants())}>
            <ArrowLeftIcon data-icon="inline-start" />
            Back to Playground
          </Link>
        </CardFooter>
      </Card>
    </main>
  )
}
