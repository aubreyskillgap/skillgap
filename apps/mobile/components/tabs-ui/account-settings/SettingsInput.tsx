import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Controller, Control } from 'react-hook-form';
import Input from '@/components/ui/Input';
import { useTheme } from '@/hooks/useThemeContext';

interface SettingsInputProps {
  name: string;
  label: string;
  placeholder: string;
  control: Control<any>;
  rules?: object;
  editable?: boolean;
  multiline?: boolean;
  numberOfLines?: number;
}

export const SettingsInput: React.FC<SettingsInputProps> = ({
  name,
  label,
  placeholder,
  control,
  rules,
  editable = true,
  multiline = false,
  numberOfLines = 1,
}) => {
  const { theme } = useTheme();
  const isDark = theme !== false;

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: isDark ? '#FFFFFF' : '#020B12' }]}>
        {label}
      </Text>
      
      <Controller
        control={control}
        name={name}
        rules={rules}
        render={({ field: { onChange, onBlur, value }, fieldState: { error } }) => (
          <Input
            placeholder={placeholder}
            onBlur={onBlur}
            onChangeText={onChange}
            value={value}
            error={error?.message}
            editable={editable}
            multiline={multiline}
            numberOfLines={numberOfLines}
          />
        )}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 4,
  },
});
