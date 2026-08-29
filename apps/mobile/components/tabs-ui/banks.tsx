import { useTheme } from "@/hooks/useThemeContext";
import { IBank, Transaction } from "@/services/transaction";
import { useEffect, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View, TextInput, ActivityIndicator } from "react-native";
import { ChevronLeftIcon, MagnifyingGlassIcon } from "react-native-heroicons/outline";

interface IBanks {
  close: () => void;
  onSelected: (bank: IBank) => void;
}

import { useBanks } from "@/hooks/api/queries/useBanks";

const Banks = ({ close, onSelected }: IBanks) => {
  const { theme } = useTheme();
  const { data: banks, isLoading } = useBanks();
  const [search, setSearch] = useState("");

  const filteredBanks = (banks || []).filter((bank) =>
    bank.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleBankSelected = (bank: IBank) => {
    onSelected(bank);
  };

  return (
    <View
      style={{
        position: "absolute",
        width: "100%",
        bottom: 0,
        backgroundColor: !theme ? "#ffffff" : "#141414",
        height: "70%",
      }}
    >
      <View
        style={{
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          paddingVertical: 15,
          backgroundColor: !theme ? "#F8F8F8" : "#1D1F20",
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 15,
            marginBottom: 10,
          }}
        >
          <TouchableOpacity onPress={close}>
            <ChevronLeftIcon
              size={24}
              color={!theme ? "#292D32" : "#ffffff"}
            />
          </TouchableOpacity>
          <Text
            style={{
              fontSize: 16,
              fontWeight: "500",
              color: !theme ? "#020B12" : "#fff",
              marginLeft: 15,
            }}
          >
            Select Bank
          </Text>
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: !theme ? "#E8E8E8" : "#27292B",
            marginHorizontal: 15,
            borderRadius: 12,
            paddingHorizontal: 12,
            height: 45,
          }}
        >
          <MagnifyingGlassIcon size={20} color="#8F8F8F" />
          <TextInput
            placeholder="Search banks..."
            placeholderTextColor="#8F8F8F"
            value={search}
            onChangeText={setSearch}
            style={{
              flex: 1,
              marginLeft: 10,
              color: !theme ? "#020B12" : "#fff",
              fontSize: 14,
            }}
          />
        </View>
      </View>
      {isLoading ? (
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <ActivityIndicator size="large" color="#1D9BF0" />
          <Text style={{ color: "#8F8F8F", marginTop: 10 }}>Loading banks...</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 20, paddingTop: 10 }}
          scrollsToTop
        >
          {filteredBanks.length > 0 ? (
            filteredBanks.map((item, index) => (
              <TouchableOpacity
                key={item.id || index}
                onPress={() => {
                  handleBankSelected(item);
                }}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: 15,
                  marginHorizontal: 5,
                  borderBottomWidth: 1,
                  borderBottomColor: !theme ? "#F0F0F0" : "#27292B",
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: "500",
                      color: !theme ? "#020B12" : "#fff",
                    }}
                  >
                    {item.name}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          ) : (
            <View style={{ padding: 20, alignItems: "center" }}>
              <Text style={{ color: "#8F8F8F" }}>No banks found matching "{search}"</Text>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
};

export default Banks;
