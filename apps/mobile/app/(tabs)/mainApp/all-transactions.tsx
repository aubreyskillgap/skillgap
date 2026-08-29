import React, { useState, useMemo } from "react";
import { 
  View, 
  Text, 
  TouchableOpacity, 
  FlatList, 
  ActivityIndicator, 
  Modal, 
  ScrollView,
  TextInput,
  Platform
} from "react-native";
import DateTimePicker from '@react-native-community/datetimepicker';
import PageContainer from "@/components/Containers";
import { useTheme } from "@/hooks/useThemeContext";
import { Router } from "@/services/router";
import { ChevronLeftIcon, ChevronDownIcon, XMarkIcon, CalendarDaysIcon } from "react-native-heroicons/outline";
import { NoTransactions } from "@/components/tabs-ui/noTransactions";
import { useTransactions } from "@/hooks/api/queries/useTransactions";
import { useTransactionStats } from "@/hooks/api/queries/useTransactionStats";
import TransactionItem from "../components/wallet/TransactionItem";
import Receipt from "../components/wallet/receipt";
import { formatNaira } from "@/utitlity/currency";

const AllTransactions = () => {
  const { theme } = useTheme();
  const isDark = theme !== false;

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();
  const currentMonthStr = `${currentYear}-${String(currentMonthIdx + 1).padStart(2, '0')}`;
  
  const [selectedMonth, setSelectedMonth] = useState<string | null>(currentMonthStr);
  const [dateRange, setDateRange] = useState<{ start: string; end: string } | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'contest' | 'inflow' | 'outflow'>('inflow');
  const [isModalVisible, setModalVisible] = useState(false);
  const [showCustomRange, setShowCustomRange] = useState(false);
  const [customStart, setCustomStart] = useState("");
  const [customEnd, setCustomEnd] = useState("");
  
  const [showReceipt, setShowReceipt] = useState(false);
  const [localSelectedTransaction, setLocalSelectedTransaction] = useState<any>(null);

  const {
    data: transactionsData,
    fetchNextPage,
    hasNextPage,
    isLoading: loading,
    isFetchingNextPage,
    refetch,
    isRefetching,
  } = useTransactions(null, selectedMonth ?? undefined, selectedCategory, dateRange?.start, dateRange?.end);

  const { data: stats, isLoading: statsLoading } = useTransactionStats(selectedMonth ?? undefined, dateRange?.start, dateRange?.end);

  const transactions = transactionsData?.pages.flat() ?? [];

  const categories = [
    { label: "Contest", value: "contest" },
    { label: "Inflow", value: "inflow" },
    { label: "Outflow", value: "outflow" },
  ];

  const months = useMemo(() => {
    const list = [];
    for (let i = 0; i <= currentMonthIdx; i++) {
      const date = new Date(currentYear, i, 1);
      list.push({
        label: date.toLocaleString('default', { month: 'long' }),
        value: `${currentYear}-${String(i + 1).padStart(2, '0')}`
      });
    }
    return list.reverse();
  }, [currentYear, currentMonthIdx]);

  const selectionLabel = useMemo(() => {
    if (dateRange) {
      return `${dateRange.start} - ${dateRange.end}`;
    }
    if (selectedMonth) {
      const [y, m] = selectedMonth.split('-');
      return new Date(parseInt(y), parseInt(m) - 1).toLocaleString('default', { month: 'long' });
    }
    return "Select period";
  }, [selectedMonth, dateRange]);

  const handleMonthSelect = (monthVal: string) => {
    setSelectedMonth(monthVal);
    setDateRange(null);
    setModalVisible(false);
  };

  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [customStartDate, setCustomStartDate] = useState(new Date());
  const [customEndDate, setCustomEndDate] = useState(new Date());

  const onStartDateChange = (event: any, selectedDate?: Date) => {
    setShowStartPicker(Platform.OS === 'ios');
    if (selectedDate) {
      setCustomStartDate(selectedDate);
      setCustomStart(selectedDate.toISOString().split('T')[0]);
    }
  };

  const onEndDateChange = (event: any, selectedDate?: Date) => {
    setShowEndPicker(Platform.OS === 'ios');
    if (selectedDate) {
      setCustomEndDate(selectedDate);
      setCustomEnd(selectedDate.toISOString().split('T')[0]);
    }
  };

  const formatDate = (date: Date) => {
    return date.toISOString().split('T')[0];
  };

  const applyCustomRange = () => {
    if (customStart && customEnd) {
      setDateRange({ start: customStart, end: customEnd });
      setSelectedMonth(null);
      setModalVisible(false);
    }
  };

  const renderMonthSelector = () => {
    return (
      <TouchableOpacity 
        onPress={() => setModalVisible(true)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          marginTop: 15,
        }}
      >
        <Text style={{ 
          color: isDark ? '#FFFFFF' : '#020B12', 
          fontSize: 16, 
          fontWeight: '500', 
          marginRight: 8 
        }}>
          {selectionLabel}
        </Text>
        <ChevronDownIcon size={20} color={isDark ? '#FFFFFF' : '#020B12'} strokeWidth={2.5} />
      </TouchableOpacity>
    );
  };

  return (
    <PageContainer backgroundColor={isDark ? "#141414" : "#FAFAFA"}>
      <View style={{ flex: 1, paddingHorizontal: 16 }}>
        {/* Header */}
        <View style={{ paddingTop: 16 }}>
          <TouchableOpacity 
            onPress={() => Router.back()}
            style={{ marginBottom: 20 }}
          >
            <ChevronLeftIcon size={24} color={isDark ? "#FFFFFF" : "#020B12"} />
          </TouchableOpacity>
          
          <Text style={{ 
            fontSize: 16, 
            fontWeight: "600", 
            color: isDark ? "#FFFFFF" : "#020B12",
            marginBottom: 20
          }}>
            Transaction History
          </Text>
        </View>

        {/* Segmented Tab Control */}
        <View style={{ 
          flexDirection: 'row', 
          backgroundColor: isDark ? '#1D1F20' : '#EDEFF1',
          borderRadius: 25,
          padding: 4,
          marginBottom: 10
        }}>
          {categories.map((cat) => (
            <TouchableOpacity
              key={cat.value}
              onPress={() => setSelectedCategory(cat.value as any)}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 22,
                backgroundColor: selectedCategory === cat.value 
                  ? (isDark ? '#313335' : '#FFFFFF') 
                  : 'transparent',
              }}
            >
              <Text style={{ 
                textAlign: 'center',
                color: selectedCategory === cat.value 
                  ? (isDark ? '#FFFFFF' : '#8F8F8F') 
                  : (isDark ? '#8F8F8F' : '#8F8F8F'),
                fontSize: 12,
                fontWeight: '500'
              }}>
                {cat.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Selection Display */}
        {renderMonthSelector()}

        {/* Stats Row */}
        <View style={{ 
          flexDirection: 'row', 
          justifyContent: 'space-between',
          marginTop: 10,
          marginBottom: 25
        }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: '#8F8F8F', fontSize: 14 }}>In: </Text>
            <Text style={{ color: isDark ? '#FFFFFF' : '#020B12', fontSize: 14, fontWeight: '500' }}>
              {statsLoading ? 0 : formatNaira(stats?.inflow ?? 0)}
            </Text>
          </View>
          
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: '#8F8F8F', fontSize: 14 }}>Out: </Text>
            <Text style={{ color: isDark ? '#FFFFFF' : '#020B12', fontSize: 14, fontWeight: '500' }}>
              {statsLoading ? 0 : formatNaira(stats?.outflow ?? 0)}
            </Text>
          </View>
        </View>

        {/* Transactions List */}
        <FlatList
          data={transactions}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TransactionItem 
              item={item} 
              onPress={(t) => {
                setLocalSelectedTransaction(t);
                setShowReceipt(true);
              }}
            />
          )}
          onEndReached={() => {
            if (hasNextPage && !isFetchingNextPage) {
              fetchNextPage();
            }
          }}
          onEndReachedThreshold={2.0}
          ListFooterComponent={() => (
            isFetchingNextPage ? (
              <ActivityIndicator style={{ paddingVertical: 20 }} />
            ) : <View style={{ height: 20 }} />
          )}
          ListEmptyComponent={() => (
            loading ? (
              <ActivityIndicator style={{ marginTop: 50 }} />
            ) : (
              <View style={{ marginTop: 50 }}>
                <NoTransactions type={selectedCategory === 'contest' ? 'contest' : null} />
              </View>
            )
          )}
          refreshing={isRefetching}
          onRefresh={refetch}
          contentContainerStyle={{
            borderWidth: 1,
            borderColor: theme === false ? "#E7F4FD" : "#27292B",
            borderRadius: 10,
            paddingVertical: 6,
            backgroundColor: theme === false ? "#FFFFFF" : "#1D1F20",
            paddingBottom: 20
          }}
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
        />
        <View style={{ height: 10 }} />
      </View>

      {/* Date Picker Modal */}
      <Modal
        visible={isModalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <TouchableOpacity 
          activeOpacity={1} 
          onPress={() => setModalVisible(false)}
          style={{ 
            flex: 1, 
            backgroundColor: 'rgba(0,0,0,0.5)', 
            justifyContent: 'flex-end' 
          }}
        >
          <TouchableOpacity 
            activeOpacity={1} 
            style={{ 
              backgroundColor: isDark ? '#1D1F20' : '#FFFFFF', 
              borderTopLeftRadius: 30, 
              borderTopRightRadius: 30,
              padding: 24,
              maxHeight: '80%'
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <Text style={{ fontSize: 16, fontWeight: '500', color: isDark ? '#FFFFFF' : '#020B12' }}>Filter by Date</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <XMarkIcon size={24} color={isDark ? '#FFFFFF' : '#020B12'} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {!showCustomRange ? (
                <>
                  <Text style={{ color: '#8F8F8F', marginBottom: 15, fontSize: 14, fontWeight: '600' }}>MONTHS</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 25 }}>
                    {months.map((m) => (
                      <TouchableOpacity
                        key={m.value}
                        onPress={() => handleMonthSelect(m.value)}
                        style={{
                          paddingHorizontal: 16,
                          paddingVertical: 10,
                          borderRadius: 20,
                          borderWidth: 1,
                          borderColor: selectedMonth === m.value ? '#1D9BF0' : (isDark ? '#313335' : '#EDEFF1'),
                          backgroundColor: selectedMonth === m.value ? '#1D9BF0' : '#E7F4FD',
                        }}
                      >
                        <Text style={{ 
                          color: selectedMonth === m.value ? '#FFFFFF' : (isDark ? '#FFFFFF' : '#1D9BF0'),
                          fontSize: 14,
                          fontWeight: '500'
                        }}>
                          {m.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <TouchableOpacity 
                    onPress={() => setShowCustomRange(true)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: 16,
                      borderRadius: 15,
                      backgroundColor: isDark ? '#313335' : '#F9F9F9',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <CalendarDaysIcon size={22} color="#1D9BF0" style={{ marginRight: 12 }} />
                      <Text style={{ fontSize: 16, fontWeight: '500', color: isDark ? '#FFFFFF' : '#020B12' }}>Custom Range</Text>
                    </View>
                    <ChevronDownIcon size={20} color={isDark ? '#FFFFFF' : '#8F8F8F'} style={{ transform: [{ rotate: '-90deg' }] }} />
                  </TouchableOpacity>
                </>
              ) : (
                <View>
                  <TouchableOpacity 
                    onPress={() => setShowCustomRange(false)}
                    style={{ marginBottom: 20 }}
                  >
                    <Text style={{ color: '#1D9BF0', fontWeight: '600' }}>← Back to Months</Text>
                  </TouchableOpacity>

                  <Text style={{ fontSize: 14, color: '#8F8F8F', marginBottom: 10 }}>Start Date</Text>
                  <TouchableOpacity
                    onPress={() => setShowStartPicker(true)}
                    style={{
                      backgroundColor: isDark ? '#313335' : '#F9F9F9',
                      padding: 15,
                      borderRadius: 12,
                      marginBottom: 20,
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <Text style={{ color: customStart ? (isDark ? '#FFFFFF' : '#020B12') : '#8F8F8F' }}>
                      {customStart || "Select start date"}
                    </Text>
                    <CalendarDaysIcon size={20} color={isDark ? '#FFFFFF' : '#8F8F8F'} />
                  </TouchableOpacity>

                  {showStartPicker && (
                    <DateTimePicker
                      value={customStartDate}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      onChange={onStartDateChange}
                      maximumDate={new Date()}
                    />
                  )}

                  <Text style={{ fontSize: 14, color: '#8F8F8F', marginBottom: 10 }}>End Date</Text>
                  <TouchableOpacity
                    onPress={() => setShowEndPicker(true)}
                    style={{
                      backgroundColor: isDark ? '#313335' : '#F9F9F9',
                      padding: 15,
                      borderRadius: 12,
                      marginBottom: 30,
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <Text style={{ color: customEnd ? (isDark ? '#FFFFFF' : '#020B12') : '#8F8F8F' }}>
                      {customEnd || "Select end date"}
                    </Text>
                    <CalendarDaysIcon size={20} color={isDark ? '#FFFFFF' : '#8F8F8F'} />
                  </TouchableOpacity>

                  {showEndPicker && (
                    <DateTimePicker
                      value={customEndDate}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      onChange={onEndDateChange}
                      maximumDate={new Date()}
                      minimumDate={customStartDate}
                    />
                  )}

                  <TouchableOpacity 
                    onPress={applyCustomRange}
                    disabled={!customStart || !customEnd}
                    style={{
                      backgroundColor: (!customStart || !customEnd) ? '#8F8F8F' : '#1D9BF0',
                      padding: 16,
                      borderRadius: 15,
                      alignItems: 'center'
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '700' }}>Apply Range</Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Receipt
        showReceipt={showReceipt}
        setShowReceipt={setShowReceipt}
        searchTransactionId={null}
        setLocalSelectedTransaction={setLocalSelectedTransaction}
        selectedTransaction={localSelectedTransaction}
      />
    </PageContainer>
  );
};

export default AllTransactions;
