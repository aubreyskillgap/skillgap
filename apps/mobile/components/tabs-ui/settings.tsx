import { useUserContext } from '@/hooks/useAppContext';
import { useTheme } from '@/hooks/useThemeContext';
import { useChatContext } from '@/components/chat/ChatProvider';
import { AuthSession } from '@/services/authSession';
import { Router } from '@/services/router';
import { User } from '@/services/user';
import { Logger } from '@/services/logger';
import { useState } from 'react';
import Entypo from '@expo/vector-icons/Entypo';
import { PersonalizedSettingsModal } from './personalized-settings/PersonalizedSettingsModal';
import {
    Image,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    ActivityIndicator,
} from 'react-native';
import type { ImageSourcePropType } from 'react-native';

// ... (omitted)

type SettingsOption = {
    id: string;
    title: string;
    /** Badge PNG for rows that ship a designed asset. */
    icon?: ImageSourcePropType;
    /** Entypo glyph name for rows rendered with the shared blue tile. */
    glyph?: 'chat';
    route: string;
    tags: string[];
};

const settingsOptions: SettingsOption[] = [
    {
        id: '1',
        title: 'Account Settings',
        icon: require('@/assets/icons/account-settings-icon.png'),
        route: '/(tabs)/components/accountSettings',
        tags: ['Name', 'Tag', 'Photo', 'Email', 'Social media Tags'],
    },
    {
        id: '2',
        title: 'Personalized Setting',
        icon: require('@/assets/icons/personalized-settings-icon.png'),
        route: '/(tabs)/components/personalizedSettings',
        tags: ['Block user', 'Arena beep'],
    },
    {
        id: '3',
        title: 'Help Center',
        icon: require('@/assets/icons/help-center-icon.png'),
        route: '/(tabs)/components/helpCenter',
        tags: ['Dispute', 'Support', 'About'],
    },
    {
        id: '4',
        title: 'Chats',
        glyph: 'chat',
        route: '/(tabs)/mainApp/chats',
        tags: ['Conversations', 'Messages'],
    },
];

const Settings = () => {
    const { theme } = useTheme();
    const { setUser } = useUserContext();
    const { unreadCount } = useChatContext();
    const [modalVisible, setModalVisible] = useState(false);
    const [deleteModal, setDeleteModal] = useState(false);
    const [personalizedModalVisible, setPersonalizedModalVisible] =
        useState(false);
    const [isDeleting, setIsDeleting] = useState(false);

    const isDark = theme === false ? false : true;

    const handleLogout = async () => {
        setModalVisible(false);
        setUser(null);
        User.clear();

        await AuthSession.logout();
    };

    const handleDeleteAccount = async () => {
        // Keep dialog open; show spinner until API returns
        setIsDeleting(true);
        try {
            const success = await User.deleteAccount();
            if (!success) {
                Logger.error('Failed to delete account from backend');
            }
        } catch (e) {
            Logger.error('Error deleting account', e);
        } finally {
            setIsDeleting(false);
            setDeleteModal(false);
            // Logout after deletion (skip server logout since sessions are already cleared on server)
            await AuthSession.logout({ skipServerLogout: true });
        }
    };

    return (
        <View>
            <View
                style={{
                    borderWidth: 1,
                    paddingHorizontal: 8,
                    paddingVertical: 16,
                    borderRadius: 10,
                    marginBottom: 12,
                    backgroundColor: theme == false ? '#FFFFFF' : '#1D1F20',
                    borderColor: theme == false ? '#E7F4FD' : '#27292B',
                }}
            >
                {settingsOptions.map((setting, index) => (
                    <TouchableOpacity
                        key={index}
                        onPress={() => {
                            if (setting.id === '2') {
                                setPersonalizedModalVisible(true);
                            } else if (setting.route) {
                                Router.push(setting.route as string);
                            }
                        }}
                        style={{
                            paddingHorizontal: 8,
                            paddingVertical: 12,
                            gap: 12,
                            flexDirection: 'row',
                            borderBottomWidth: 1,
                            borderColor: theme == false ? '#F7F7F7' : '#27292B',
                        }}
                    >
                        {setting.icon ? (
                            <Image
                                source={setting.icon}
                                style={{ width: 20, height: 20 }}
                            />
                        ) : (
                            <View style={styles.glyphIconTile}>
                                <Entypo
                                    name={setting.glyph ?? 'chat'}
                                    size={12}
                                    color='#FFFFFF'
                                />
                            </View>
                        )}

                        <View style={{ flex: 1 }}>
                            <Text
                                style={{
                                    marginBottom: 4,
                                    fontSize: 12,
                                    fontWeight: '500',
                                    color: theme == false ? '#000' : '#FFFFFF',
                                }}
                            >
                                {setting.title}
                            </Text>

                            <View
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    columnGap: 4,
                                    flexWrap: 'wrap',
                                }}
                            >
                                {setting.tags.map((tag, index) => (
                                    <Text
                                        key={index}
                                        style={{
                                            fontSize: 10,
                                            color:
                                                theme == false
                                                    ? '#333333'
                                                    : '#8F8F8F',
                                        }}
                                    >
                                        {tag}{' '}
                                        {index !== setting.tags.length - 1
                                            ? '•'
                                            : ''}
                                    </Text>
                                ))}
                            </View>
                        </View>

                        {setting.id === '4' && unreadCount > 0 ? (
                            <View
                                accessibilityRole='text'
                                accessibilityLabel={`${unreadCount} unread messages`}
                                style={{
                                    minWidth: 20,
                                    height: 20,
                                    borderRadius: 10,
                                    paddingHorizontal: 6,
                                    backgroundColor: '#1D9BF0',
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                }}
                            >
                                <Text
                                    style={{
                                        fontSize: 12,
                                        fontWeight: '600',
                                        color: '#FFFFFF',
                                    }}
                                >
                                    {unreadCount > 9 ? '9+' : unreadCount}
                                </Text>
                            </View>
                        ) : null}
                    </TouchableOpacity>
                ))}
            </View>

            {/* Logout Button */}
            <TouchableOpacity
                onPress={() => {
                    setModalVisible(true);
                }}
                style={{
                    borderWidth: 1,
                    paddingHorizontal: 8,
                    paddingVertical: 16,
                    borderRadius: 24,
                    marginBottom: 12,
                    borderColor: theme == false ? '#E7F4FD' : '#27292B',
                    backgroundColor: theme == false ? '#FFFFFF' : '#1D1F20',
                }}
            >
                <View style={{ flexDirection: 'row', paddingHorizontal: 8 }}>
                    <Image
                        source={require('@/assets/icons/logout-icon.png')}
                        style={{ width: 20, height: 20, marginRight: 8 }}
                    />
                    <Text
                        style={{
                            fontSize: 12,
                            fontWeight: '500',
                            color: theme == false ? '#000' : '#FFFFFF',
                        }}
                    >
                        Log Out
                    </Text>
                </View>
            </TouchableOpacity>

            {/* Delete Account Button */}
            <TouchableOpacity
                onPress={() => {
                    setDeleteModal(true);
                }}
                style={{
                    borderWidth: 1,
                    paddingHorizontal: 8,
                    paddingVertical: 16,
                    borderRadius: 24,
                    marginBottom: 12,
                    borderColor: theme == false ? '#E7F4FD' : '#27292B',
                    backgroundColor: theme == false ? '#FFFFFF' : '#EF4444',
                }}
            >
                <View style={{ flexDirection: 'row', paddingHorizontal: 8 }}>
                    <Image
                        source={require('@/assets/icons/bin-icon.png')}
                        style={{ width: 20, height: 20, marginRight: 8 }}
                    />
                    <Text
                        style={{
                            fontSize: 12,
                            fontWeight: '500',
                            color: theme == false ? '#EF4444' : '#fff',
                        }}
                    >
                        Delete Account
                    </Text>
                </View>
            </TouchableOpacity>

            {/* Logout Modal */}
            {modalVisible ? (
                <Modal
                    animationType='fade'
                    transparent={true}
                    visible={modalVisible}
                >
                    <View
                        style={[
                            styles.modalContainer,
                            {
                                backgroundColor: isDark
                                    ? 'rgba(0,0,0,0.7)'
                                    : 'rgba(0,0,0,0.6)',
                            },
                        ]}
                    >
                        <View
                            style={[
                                styles.modalContent,
                                {
                                    backgroundColor: isDark
                                        ? 'rgba(0,0,0,0.7)'
                                        : '#fff',
                                },
                            ]}
                        >
                            <Image
                                source={require('@/assets/icons/warning.png')}
                                style={styles.warningIcon}
                            />
                            <Text style={styles.modalTitle}>
                                Wait a minute!
                            </Text>
                            <Text style={styles.modalText}>
                                Are you sure you want to logout your Skillgap
                                account?
                            </Text>
                            <View style={styles.buttonRow}>
                                <TouchableOpacity
                                    style={styles.yesButton}
                                    onPress={() => handleLogout()}
                                >
                                    <Text style={styles.yesText}>Yes</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.noButton}
                                    onPress={() => setModalVisible(false)}
                                >
                                    <Text style={styles.noText}>No</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            ) : null}

            {/* Delete Account Modal */}
            {deleteModal ? (
                <Modal
                    animationType='fade'
                    transparent={true}
                    visible={deleteModal}
                >
                    <View
                        style={[
                            styles.modalContainer,
                            {
                                backgroundColor: isDark
                                    ? 'rgba(0,0,0,0.7)'
                                    : 'rgba(0,0,0,0.6)',
                            },
                        ]}
                    >
                        <View
                            style={[
                                styles.modalContent,
                                {
                                    backgroundColor: isDark
                                        ? 'rgba(0,0,0,0.7)'
                                        : '#fff',
                                },
                            ]}
                        >
                            <Image
                                source={require('@/assets/icons/warning.png')}
                                style={styles.warningIcon}
                            />
                            <Text style={styles.modalTitle}>
                                Wait a minute!
                            </Text>
                            <Text style={styles.modalText}>
                                Are you sure you want to delete your Skillgap
                                account? This action cannot be undone.
                            </Text>
                            <View style={styles.buttonRow}>
                                <TouchableOpacity
                                    style={[
                                        styles.yesButton,
                                        isDeleting && { opacity: 0.7 },
                                    ]}
                                    onPress={handleDeleteAccount}
                                    disabled={isDeleting}
                                >
                                    {isDeleting ? (
                                        <ActivityIndicator color='#fff' />
                                    ) : (
                                        <Text style={styles.yesText}>Yes</Text>
                                    )}
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[
                                        styles.noButton,
                                        isDeleting && { opacity: 0.5 },
                                    ]}
                                    onPress={() => setDeleteModal(false)}
                                    disabled={isDeleting}
                                >
                                    <Text style={styles.noText}>Cancel</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </View>
                </Modal>
            ) : null}

            <PersonalizedSettingsModal
                isVisible={personalizedModalVisible}
                onClose={() => setPersonalizedModalVisible(false)}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    glyphIconTile: {
        width: 20,
        height: 20,
        borderRadius: 3,
        backgroundColor: '#1D9BF0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalContent: {
        backgroundColor: '#1A1A1A',
        padding: 20,
        borderRadius: 10,
        alignItems: 'center',
        width: '85%',
    },
    warningIcon: {
        width: 80,
        height: 80,
        marginBottom: 10,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#FFF',
    },
    modalText: {
        color: '#AAA',
        fontSize: 14,
        textAlign: 'center',
        marginVertical: 10,
    },
    buttonRow: {
        flexDirection: 'row',
        marginTop: 20,
        gap: 20,
    },
    yesButton: {
        borderColor: '#D42620',
        borderWidth: 2,
        paddingVertical: 10,
        paddingHorizontal: 25,
        borderRadius: 100,
        marginRight: 10,
        width: 100,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
    },
    yesText: {
        color: '#FF4444',
        fontSize: 16,
        fontWeight: 'bold',
    },
    noButton: {
        backgroundColor: '#D42620',
        paddingVertical: 10,
        paddingHorizontal: 25,
        borderRadius: 100,
        width: 100,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
    },
    noText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: 'bold',
    },
});
export default Settings;
