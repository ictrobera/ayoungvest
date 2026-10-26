import { InboxIcon, PlusIcon } from 'lucide-react';
import { useForm } from 'react-hook-form';

import { Example, GallerySection } from './GallerySection';

import { Avatar, AvatarFallback } from '@/shared/ui/avatar';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/shared/ui/command';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/shared/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/shared/ui/form';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/shared/ui/sheet';
import { Skeleton } from '@/shared/ui/skeleton';
import { Switch } from '@/shared/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { Textarea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/ui/tooltip';

// The shadcn primitives (PM0.3-S01) with their variants, sizes, disabled and error states.
// Dev-only gallery (PM0.3-S11): labels are not translated.

const BUTTON_VARIANTS = [
  'default',
  'secondary',
  'outline',
  'ghost',
  'destructive',
  'link',
] as const;
const BUTTON_SIZES = ['xs', 'sm', 'default', 'lg'] as const;
const BADGE_VARIANTS = ['default', 'secondary', 'outline', 'destructive'] as const;

function ExampleForm() {
  const form = useForm<{ title: string }>({ defaultValues: { title: '' } });
  return (
    <Form {...form}>
      <form
        className="w-full max-w-sm space-y-3"
        onSubmit={form.handleSubmit(() => form.setError('title', { message: 'Example error' }))}
      >
        <FormField
          control={form.control}
          name="title"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Project title</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormDescription>Submit to see the error state.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" className="h-11">
          Submit
        </Button>
      </form>
    </Form>
  );
}

/** Every shadcn primitive in its variants and states (dev only, PM0.3-S11). */
export function PrimitivesSection() {
  return (
    <GallerySection id="primitives" title="Primitives">
      <Example title="Button: variants">
        {BUTTON_VARIANTS.map((variant) => (
          <Button key={variant} variant={variant}>
            {variant}
          </Button>
        ))}
      </Example>
      <Example title="Button: sizes, icon, disabled">
        {BUTTON_SIZES.map((size) => (
          <Button key={size} size={size}>
            {size}
          </Button>
        ))}
        <Button size="icon" aria-label="Add">
          <PlusIcon />
        </Button>
        <Button disabled>disabled</Button>
      </Example>
      <Example title="Badge">
        {BADGE_VARIANTS.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </Example>
      <Example title="Input, Textarea, Label (normal, disabled, error)">
        <div className="grid w-full gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="g-input">Name</Label>
            <Input id="g-input" placeholder="Placeholder" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="g-disabled">Disabled</Label>
            <Input id="g-disabled" disabled value="Disabled" readOnly />
          </div>
          <div className="space-y-1">
            <Label htmlFor="g-error">Error</Label>
            <Input id="g-error" aria-invalid defaultValue="Invalid value" />
          </div>
          <div className="space-y-1 sm:col-span-3">
            <Label htmlFor="g-textarea">Description</Label>
            <Textarea id="g-textarea" placeholder="Longer text" />
          </div>
        </div>
      </Example>
      <Example title="Checkbox, Switch, RadioGroup">
        <div className="flex items-center gap-2">
          <Checkbox id="g-check" defaultChecked />
          <Label htmlFor="g-check">Checked</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox id="g-check-off" disabled />
          <Label htmlFor="g-check-off">Disabled</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="g-switch" defaultChecked />
          <Label htmlFor="g-switch">Switch</Label>
        </div>
        <RadioGroup defaultValue="a" aria-label="Example options" className="flex gap-4">
          {['a', 'b'].map((value) => (
            <div key={value} className="flex items-center gap-2">
              <RadioGroupItem id={`g-radio-${value}`} value={value} />
              <Label htmlFor={`g-radio-${value}`}>Option {value.toUpperCase()}</Label>
            </div>
          ))}
        </RadioGroup>
      </Example>
      <Example title="Select">
        <Select defaultValue="one">
          <SelectTrigger aria-label="Example select" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="one">One</SelectItem>
            <SelectItem value="two">Two</SelectItem>
          </SelectContent>
        </Select>
      </Example>
      <Example title="Tabs">
        <Tabs defaultValue="first" className="w-full max-w-md">
          <TabsList>
            <TabsTrigger value="first">First</TabsTrigger>
            <TabsTrigger value="second">Second</TabsTrigger>
          </TabsList>
          <TabsContent value="first">First panel</TabsContent>
          <TabsContent value="second">Second panel</TabsContent>
        </Tabs>
      </Example>
      <Example title="Avatar, Tooltip, Skeleton">
        <Avatar>
          <AvatarFallback>AV</AvatarFallback>
        </Avatar>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="outline" size="icon" aria-label="Inbox">
              <InboxIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Tooltip text</TooltipContent>
        </Tooltip>
        <Skeleton className="h-6 w-40" />
      </Example>
      <Example title="Dialog, Sheet, DropdownMenu, Toast">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">Open dialog</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dialog title</DialogTitle>
              <DialogDescription>Dialog description.</DialogDescription>
            </DialogHeader>
          </DialogContent>
        </Dialog>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">Open sheet</Button>
          </SheetTrigger>
          <SheetContent side="bottom">
            <SheetHeader>
              <SheetTitle>Sheet title</SheetTitle>
            </SheetHeader>
          </SheetContent>
        </Sheet>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">Open menu</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem>First item</DropdownMenuItem>
            <DropdownMenuItem>Second item</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="outline"
          onClick={() =>
            void showToast((toast) =>
              toast('Toast message', { action: { label: 'Action', onClick: () => {} } }),
            )
          }
        >
          Show toast
        </Button>
      </Example>
      <Example title="Command">
        <Command className="max-w-sm rounded-md border">
          <CommandInput placeholder="Search" aria-label="Search" />
          <CommandList>
            <CommandEmpty>No results</CommandEmpty>
            <CommandGroup heading="Group">
              <CommandItem>First result</CommandItem>
              <CommandItem>Second result</CommandItem>
            </CommandGroup>
          </CommandList>
        </Command>
      </Example>
      <Example title="Form (react-hook-form)">
        <ExampleForm />
      </Example>
    </GallerySection>
  );
}
