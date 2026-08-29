import { Button } from '@/components/ui/button';
import { FormDescription, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useWatch } from 'react-hook-form';

export default function CommissionField({
  control,
  watch,
  setValue,
  getValues,
  name,
  typeMenuName,
  label,
}: {
  control: any;
  watch?: any; // kept for backwards compatibility but unused
  setValue: any;
  getValues: any;
  name: any;
  typeMenuName: any;
  label: string;
}) {
  const selectedType = useWatch({
    control,
    name: typeMenuName as string,
  }) as string;

  const currencySymbol = useWatch({
    control,
    name: 'currency',
  }) as string;

  return (
    <div className="space-y-4 rounded-lg border p-4 bg-muted/20">
      <FormField control={control} name={typeMenuName} render={({ field }) => (
        <FormItem className="flex flex-row items-center justify-between flex-wrap">
          <div className="space-y-0.5">
            <FormLabel className="text-base">{label}</FormLabel>
            <FormDescription>Choose commission format.</FormDescription>
          </div>
          <FormControl>
            <div className="flex items-center bg-muted p-1 rounded-md">
              <Button
                type="button"
                variant={field.value === 'fixed' ? 'default' : 'outline'}
                size='xs'
                className='rounded'
                onClick={() => field.onChange('fixed')}
              >
                Fixed
              </Button>
              <Button
                type="button"
                variant={field.value === 'percentage' ? 'default' : 'outline'}
                size='xs'
                className='rounded'
                onClick={() => {
                  field.onChange('percentage');
                  const currentVal = getValues(name);
                  if (currentVal > 100) {
                    setValue(name, 100, { shouldValidate: true, shouldDirty: true });
                  }
                }}
              >
                Percentage
              </Button>
            </div>
          </FormControl>
        </FormItem>
      )} />
      
      <FormField control={control} name={name} render={({ field }) => (
        <FormItem>
          <FormControl>
            <div className="flex items-center space-x-2">
              <span className="text-muted-foreground font-medium text-sm flex items-center justify-center bg-muted h-10 px-3 rounded-md border border-input">
                 {String(selectedType) === 'percentage' ? '%' : (currencySymbol || '₦')}
              </span>
              <Input 
                type="number" 
                step="0.01" 
                className="flex-1" 
                max={String(selectedType) === 'percentage' ? 100 : undefined}
                {...field}
                onChange={(e) => {
                  let val = parseFloat(e.target.value);
                  if (String(selectedType) === 'percentage' && val > 100) {
                    field.onChange(100);
                  } else {
                    field.onChange(e);
                  }
                }}
              />
            </div>
          </FormControl>
          <FormMessage />
        </FormItem>
      )} />
    </div>
  );
}