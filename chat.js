import { auth, db, generateChatKey, showStatusMessage } from './auth.js';
import { 
    onAuthStateChanged,
    signOut
} from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js';
import {
    doc,
    getDoc,
    setDoc,
    updateDoc,
    collection,
    addDoc,
    query,
    where,
    orderBy,
    onSnapshot,
    deleteDoc,
    getDocs,
    serverTimestamp
} from 'https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js';

let currentUser = null;
let currentUserData = null;
let currentChatPartnerKey = null;
let messagesListener = null;

// تهيئة الدردشة
document.addEventListener('DOMContentLoaded', async function() {
    // التحقق من تسجيل الدخول
    onAuthStateChanged(auth, async (user) => {
        if (!user) {
            window.location.href = 'index.html';
            return;
        }
        
        currentUser = user;
        await loadUserData();
        setupEventListeners();
        updateUI();
    });
});

// تحميل بيانات المستخدم
async function loadUserData() {
    try {
        const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
        if (userDoc.exists()) {
            currentUserData = userDoc.data();
            
            if (currentUserData.banned) {
                await signOut(auth);
                showStatusMessage('تم حظر حسابك', 'error');
                window.location.href = 'index.html';
                return;
            }
            
            // تحديث واجهة المستخدم
            document.getElementById('userEmail').textContent = currentUser.email;
            document.getElementById('userRole').textContent = getRoleArabic(currentUserData.role);
            document.getElementById('chatKeyDisplay').textContent = currentUserData.chatKey;
            
            // إخفاء زر لوحة التحكم للمستخدمين العاديين
            const adminBtn = document.getElementById('goToAdmin');
            if (adminBtn && currentUserData.role === 'user') {
                adminBtn.style.display = 'none';
            }
        }
    } catch (error) {
        console.error('خطأ في تحميل بيانات المستخدم:', error);
    }
}

// إعداد مستمعي الأحداث
function setupEventListeners() {
    // نسخ مفتاح الدردشة
    document.getElementById('copyChatKey')?.addEventListener('click', copyChatKey);
    
    // إنشاء مفتاح جديد
    document.getElementById('regenerateChatKey')?.addEventListener('click', regenerateChatKey);
    
    // بدء دردشة جديدة
    document.getElementById('startChat')?.addEventListener('click', startNewChat);
    
    // إرسال رسالة
    document.getElementById('sendMessage')?.addEventListener('click', sendMessage);
    document.getElementById('messageInput')?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });
    
    // تسجيل الخروج
    document.getElementById('logoutBtn')?.addEventListener('click', handleLogout);
    
    // الانتقال إلى لوحة التحكم
    document.getElementById('goToAdmin')?.addEventListener('click', () => {
        window.location.href = 'admin.html';
    });
    
    // مسح الدردشة
    document.getElementById('clearChat')?.addEventListener('click', clearCurrentChat);
}

// تحديث واجهة المستخدم
function updateUI() {
    updateConnectionStatus();
    loadActiveChats();
}

// تحديث حالة الاتصال
function updateConnectionStatus() {
    const statusEl = document.getElementById('connectionStatus');
    if (statusEl) {
        statusEl.innerHTML = '<i class="fas fa-circle"></i> متصل';
        statusEl.querySelector('i').style.color = '#10b981';
    }
}

// تحميل الدردشات النشطة
async function loadActiveChats() {
    try {
        const chatsList = document.getElementById('activeChatsList');
        if (!chatsList) return;
        
        // هنا يمكنك إضافة منطق لتحميل الدردشات النشطة
        // هذا مثال أساسي
        chatsList.innerHTML = '<div class="chat-item"><i class="fas fa-info-circle"></i> لا توجد دردشات نشطة</div>';
    } catch (error) {
        console.error('خطأ في تحميل الدردشات:', error);
    }
}

// نسخ مفتاح الدردشة
async function copyChatKey() {
    try {
        await navigator.clipboard.writeText(currentUserData.chatKey);
        showStatusMessage('تم نسخ المفتاح إلى الحافظة', 'success');
    } catch (error) {
        showStatusMessage('خطأ في النسخ', 'error');
    }
}

// إنشاء مفتاح جديد
async function regenerateChatKey() {
    if (!confirm('هل تريد إنشاء مفتاح جديد؟ سيحتاج الأشخاص إلى المفتاح الجديد للاتصال بك.')) {
        return;
    }
    
    try {
        const newChatKey = generateChatKey();
        await updateDoc(doc(db, 'users', currentUser.uid), {
            chatKey: newChatKey,
            updatedAt: serverTimestamp()
        });
        
        currentUserData.chatKey = newChatKey;
        document.getElementById('chatKeyDisplay').textContent = newChatKey;
        showStatusMessage('تم إنشاء مفتاح جديد', 'success');
    } catch (error) {
        showStatusMessage('خطأ في إنشاء المفتاح', 'error');
    }
}

// بدء دردشة جديدة
async function startNewChat() {
    const partnerKey = document.getElementById('partnerChatKey').value.trim();
    
    if (!partnerKey || partnerKey.length !== 20) {
        showStatusMessage('مفتاح الدردشة يجب أن يكون 20 حرفاً', 'error');
        return;
    }
    
    if (partnerKey === currentUserData.chatKey) {
        showStatusMessage('لا يمكنك استخدام مفتاحك الخاص', 'error');
        return;
    }
    
    currentChatPartnerKey = partnerKey;
    
    // تحديث واجهة المستخدم
    document.getElementById('currentPartner').textContent = `مستخدم بمفتاح: ${partnerKey.substring(0, 8)}...`;
    document.getElementById('messageInput').disabled = false;
    document.getElementById('sendMessage').disabled = false;
    
    // تحميل الرسائل السابقة
    loadMessages(partnerKey);
}

// تحميل الرسائل
async function loadMessages(partnerKey) {
    if (messagesListener) {
        messagesListener(); // إلغاء المستمع السابق
    }
    
    const messagesContainer = document.getElementById('messagesContainer');
    messagesContainer.innerHTML = '';
    
    try {
        const q = query(
            collection(db, 'messages'),
            where('chatKey', '==', currentUserData.chatKey + '_' + partnerKey),
            orderBy('timestamp', 'asc')
        );
        
        messagesListener = onSnapshot(q, (snapshot) => {
            messagesContainer.innerHTML = '';
            
            snapshot.forEach((doc) => {
                const message = doc.data();
                displayMessage(message);
            });
            
            // التمرير للأسفل
            messagesContainer.scrollTop = messagesContainer.scrollHeight;
        });
    } catch (error) {
        console.error('خطأ في تحميل الرسائل:', error);
    }
}

// عرض رسالة
function displayMessage(message) {
    const messagesContainer = document.getElementById('messagesContainer');
    const messageDiv = document.createElement('div');
    
    const isSent = message.senderChatKey === currentUserData.chatKey;
    
    messageDiv.className = `message ${isSent ? 'sent' : 'received'}`;
    
    const time = message.timestamp?.toDate ? 
        message.timestamp.toDate().toLocaleTimeString('ar-EG', { 
            hour: '2-digit', 
            minute: '2-digit' 
        }) : 'الآن';
    
    messageDiv.innerHTML = `
        <div class="message-content">${message.content}</div>
        <div class="message-time">${time}</div>
    `;
    
    messagesContainer.appendChild(messageDiv);
}

// إرسال رسالة
async function sendMessage() {
    if (!currentChatPartnerKey) {
        showStatusMessage('اختر دردشة أولاً', 'error');
        return;
    }
    
    const messageInput = document.getElementById('messageInput');
    const content = messageInput.value.trim();
    
    if (!content) return;
    
    try {
        // إنشاء معرف فريد للدردشة
        const chatId = [currentUserData.chatKey, currentChatPartnerKey].sort().join('_');
        
        await addDoc(collection(db, 'messages'), {
            content: content,
            senderChatKey: currentUserData.chatKey,
            receiverChatKey: currentChatPartnerKey,
            chatKey: chatId,
            timestamp: serverTimestamp(),
            encrypted: false
        });
        
        messageInput.value = '';
        
        // تحديث وقت آخر نشاط
        await updateDoc(doc(db, 'users', currentUser.uid), {
            lastSeen: serverTimestamp()
        });
        
    } catch (error) {
        console.error('خطأ في إرسال الرسالة:', error);
        showStatusMessage('خطأ في إرسال الرسالة', 'error');
    }
}

// مسح الدردشة الحالية
async function clearCurrentChat() {
    if (!currentChatPartnerKey || !confirm('هل تريد مسح هذه الدردشة؟')) {
        return;
    }
    
    try {
        const chatId = [currentUserData.chatKey, currentChatPartnerKey].sort().join('_');
        const q = query(
            collection(db, 'messages'),
            where('chatKey', '==', chatId)
        );
        
        const snapshot = await getDocs(q);
        const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
        
        await Promise.all(deletePromises);
        
        const messagesContainer = document.getElementById('messagesContainer');
        messagesContainer.innerHTML = '<div class="empty-state"><i class="fas fa-check-circle"></i><h3>تم مسح الدردشة</h3></div>';
        
        showStatusMessage('تم مسح الدردشة', 'success');
    } catch (error) {
        console.error('خطأ في مسح الدردشة:', error);
        showStatusMessage('خطأ في مسح الدردشة', 'error');
    }
}

// تسجيل الخروج
async function handleLogout() {
    try {
        if (messagesListener) {
            messagesListener();
        }
        
        await signOut(auth);
        window.location.href = 'index.html';
    } catch (error) {
        console.error('خطأ في تسجيل الخروج:', error);
    }
}

// تحويل الدور للغة العربية
function getRoleArabic(role) {
    const roles = {
        'user': 'مستخدم',
        'admin': 'مدير',
        'super_admin': 'مدير عام'
    };
    return roles[role] || role;
}

// عرض رسالة حالة في الدردشة
function showStatusMessage(message, type = 'error') {
    const statusEl = document.createElement('div');
    statusEl.className = `status-message ${type}`;
    statusEl.textContent = message;
    
    document.body.appendChild(statusEl);
    
    setTimeout(() => {
        statusEl.remove();
    }, 3000);
}