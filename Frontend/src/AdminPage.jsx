
import { useState, useEffect } from 'react';
import './AdminPage.css';
import Cropper from 'react-easy-crop'

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
const getCroppedImage = (imageSrc, pixelCrop, originalFile) => {
  return new Promise((resolve, reject) => {
    const image = new Image()

    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = pixelCrop.width
      canvas.height = pixelCrop.height

      const context = canvas.getContext('2d')

      if (!context) {
        reject(new Error('Could not crop this image.'))
        return
      }

      context.drawImage(
        image,
        pixelCrop.x,
        pixelCrop.y,
        pixelCrop.width,
        pixelCrop.height,
        0,
        0,
        pixelCrop.width,
        pixelCrop.height
      )

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Image cropping failed.'))
            return
          }

          const extension =
            blob.type === 'image/png'
              ? 'png'
              : blob.type === 'image/webp'
                ? 'webp'
                : 'jpg'

          const fileName = originalFile.name.replace(/\.[^.]+$/, '')

          const croppedFile = new File(
            [blob],
            `${fileName}-cropped.${extension}`,
            {
              type: blob.type,
              lastModified: Date.now()
            }
          )

          resolve(croppedFile)
        },
        originalFile.type || 'image/jpeg',
        0.92
      )
    }

    image.onerror = () => reject(new Error('Could not load the selected image.'))
    image.src = imageSrc
  })
}
function AdminPage({ onSignOut, api }) {
  const [activeTab, setActiveTab] = useState('Dashboard');

  // CATEGORY STATES
  const [categories, setCategories] = useState([]);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryPage, setCategoryPage] = useState(1);
  const [categoryCount, setCategoryCount] = useState(0);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [categoryError, setCategoryError] = useState('');
  const [deletedCategories, setDeletedCategories] = useState([]);
  const [showDeletedCategories, setShowDeletedCategories] = useState(false);
  const [deletedCategoryLoading, setDeletedCategoryLoading] = useState(false);
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryDescription, setCategoryDescription] = useState('');
  
  // COUPON STATES
  const [coupons, setCoupons] = useState([]);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);

  const [couponCode, setCouponCode] = useState('');
  const [couponDiscountType, setCouponDiscountType] = useState('Percentage');
  const [couponDiscountValue, setCouponDiscountValue] = useState('');
  const [couponMinimumAmount, setCouponMinimumAmount] = useState('0');
  const [couponMaximumDiscount, setCouponMaximumDiscount] = useState('');
  const [couponValidFrom, setCouponValidFrom] = useState('');
  const [couponValidUntil, setCouponValidUntil] = useState('');
  const [couponUsageLimit, setCouponUsageLimit] = useState('');
  const [couponIsActive, setCouponIsActive] = useState(true);
      // OFFER STATES
  const [offers, setOffers] = useState([]);
  const [offerProducts, setOfferProducts] = useState([]);
  const [offerSearch, setOfferSearch] = useState('');
  const [offerPage, setOfferPage] = useState(1);
  const [offerCount, setOfferCount] = useState(0);
  const [offerLoading, setOfferLoading] = useState(false);
  const [offerError, setOfferError] = useState('');
  const [showOfferForm, setShowOfferForm] = useState(false);
  const [editingOffer, setEditingOffer] = useState(null);

  const [offerName, setOfferName] = useState('');
  const [offerProduct, setOfferProduct] = useState('');
  const [offerDiscountType, setOfferDiscountType] = useState('Percentage');
  const [offerDiscountValue, setOfferDiscountValue] = useState('');
  const [offerValidFrom, setOfferValidFrom] = useState('');
  const [offerValidUntil, setOfferValidUntil] = useState('');
  const [offerIsActive, setOfferIsActive] = useState(true);
  // PRODUCT STATES
  const [products, setProducts] = useState([]);
  const [productCategories, setProductCategories] = useState([]);
  const [productSearch, setProductSearch] = useState('');
  const [productPage, setProductPage] = useState(1);
  const [productCount, setProductCount] = useState(0);
  const [productLoading, setProductLoading] = useState(false);
  const [productError, setProductError] = useState('');

  // DELETED PRODUCT STATES
  const [deletedProducts, setDeletedProducts] = useState([]);
  const [showDeletedProducts, setShowDeletedProducts] = useState(false);
  const [deletedProductLoading, setDeletedProductLoading] = useState(false);

  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productName, setProductName] = useState('');
  const [productDescription, setProductDescription] = useState('');
  const [productPrice, setProductPrice] = useState('');
  const [productCategory, setProductCategory] = useState('');
  const [productStock, setProductStock] = useState('');
  const [variant50Price, setVariant50Price] = useState('');
  const [variant50Stock, setVariant50Stock] = useState('');
  const [variant100Price, setVariant100Price] = useState('');
  const [variant100Stock, setVariant100Stock] = useState('');
  const [productPublished, setProductPublished] = useState(true);
  const [productImages, setProductImages] = useState([]);


  // PRODUCT IMAGE CROP STATES
  const [cropQueue, setCropQueue] = useState([]);
  const [cropIndex, setCropIndex] = useState(0);
  const [cropOpen, setCropOpen] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState(null);
  // HANDLE PRODUCT IMAGE SELECTION
const handleProductImageSelection = (e) => {
  const files = Array.from(e.target.files || []);

  if (!files.length) return;

  const queue = files.map((file) => ({
    file,
    url: URL.createObjectURL(file)
  }));

  setCropQueue(queue);
  setCropIndex(0);
  setCrop({ x: 0, y: 0 });
  setZoom(1);
  setCroppedAreaPixels(null);
  setCropOpen(true);

  e.target.value = '';
};

// HANDLE CROP POSITION
const handleCropComplete = (croppedArea, croppedAreaPixels) => {
  setCroppedAreaPixels(croppedAreaPixels);
};

// SAVE CROPPED PRODUCT IMAGE
const handleConfirmProductCrop = async () => {
  const current = cropQueue[cropIndex];

  if (!current || !croppedAreaPixels) return;

  try {
    const croppedFile = await getCroppedImage(
      current.url,
      croppedAreaPixels,
      current.file
    );

    setProductImages((currentImages) => [
      ...currentImages,
      croppedFile
    ]);

    if (cropIndex < cropQueue.length - 1) {
      setCropIndex((index) => index + 1);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
    } else {
      cropQueue.forEach((item) => URL.revokeObjectURL(item.url));
      setCropQueue([]);
      setCropOpen(false);
    }
  } catch (error) {
    setProductError(error.message);
  }
};

// CANCEL IMAGE CROPPING
const handleCancelProductCrop = () => {
  cropQueue.forEach((item) => URL.revokeObjectURL(item.url));
  setCropQueue([]);
  setCropOpen(false);
  setCroppedAreaPixels(null);
};
  // ORDER STATES
  const [orders, setOrders] = useState([]);
  const [orderPage, setOrderPage] = useState(1);
  const [orderCount, setOrderCount] = useState(0);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [orderOrdering, setOrderOrdering] = useState('-created_at');
  const [selectedOrder, setSelectedOrder] = useState(null);

  // RETURN REQUEST STATES
  const [returnRequests, setReturnRequests] = useState([]);
  const [returnPage, setReturnPage] = useState(1);
  const [returnCount, setReturnCount] = useState(0);
  const [returnLoading, setReturnLoading] = useState(false);
  const [returnError, setReturnError] = useState('');
  const [returnRefresh, setReturnRefresh] = useState(0);
    // REVIEW STATES
  const [reviews, setReviews] = useState([]);
  const [reviewSearch, setReviewSearch] = useState('');
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewCount, setReviewCount] = useState(0);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState('');

// CUSTOMER STATES
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState(''); 
  const [customerPage, setCustomerPage] = useState(1);
  const [customerCount, setCustomerCount] = useState(0);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerError, setCustomerError] = useState('');
  // DASHBOARD STATES
  const [dashboard, setDashboard] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  // SALES REPORT STATES
  const [salesReport, setSalesReport] = useState(null);
  const [salesLoading, setSalesLoading] = useState(false);
  const [salesError, setSalesError] = useState('');
  const [salesPeriod, setSalesPeriod] = useState('monthly');
  const [salesStartDate, setSalesStartDate] = useState('');
  const [salesEndDate, setSalesEndDate] = useState('');

  // STORE SETTINGS STATES
  const [storeSettings, setStoreSettings] = useState({
    store: {
      store_name: '',
      store_email: '',
      store_phone: '',
      store_address: '',
      currency: 'INR',
      low_stock_threshold: 5
    },
    admin: {
      first_name: '',
      last_name: '',
      email: ''
    }
  });
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const [settingsMessage, setSettingsMessage] = useState('');
  // ADMIN PROFILE PHOTO STATES
  const [profilePhoto, setProfilePhoto] = useState('');
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoSaving, setPhotoSaving] = useState(false);
  // SIDEBAR
  const menuItems = [
    'Dashboard',
    'Products',
    'Categories',
    'Orders',
    'Return Requests',
    'Customers',
    'Reviews',
    'Offers & Discounts',
    'Coupons',
    'Sales Report',
    'My Profile'
  ];

  const descriptions = {
    Dashboard: 'Overview of your store performance and activity.',
    Products: 'Manage your store products, images, prices and stock.',
    Categories: 'Create, edit and organise product categories.',
    Orders: 'View customer orders and manage order status.',
    'Return Requests': 'Review and manage customer return requests.',
    Customers: 'Review customer accounts and manage access.',
    Reviews: 'View and manage customer product reviews.',
    'Offers & Discounts': 'Create and manage store offers and discounts.',
    Coupons: 'Create and manage promotional coupon codes.',
    'Sales Report': 'Review your store sales and revenue reports.',
    'My Profile': 'View and update your administrator profile.'
  };

  // LOAD DASHBOARD
  useEffect(() => {
    if (activeTab !== 'Dashboard') return;

    const loadDashboard = async () => {
      setDashboardLoading(true);
      setDashboardError('');

      try {
        const data = await api('/admin/dashboard/');
        setDashboard(data);
      } catch (error) {
        setDashboardError(error.message);
      } finally {
        setDashboardLoading(false);
      }
    };

    loadDashboard();
  }, [activeTab]);
   // LOAD ADMIN PROFILE PHOTO
useEffect(() => {
  if (activeTab !== 'My Profile' && activeTab !== 'Dashboard') return;

  const loadProfilePhoto = async () => {
    try {
      const data = await api('/admin/profile-photo/');
      setProfilePhoto(data.profile_image || '');
      setPhotoPreview(data.profile_image || '');
    } catch (error) {
      setSettingsError(error.message);
    }
  };

  loadProfilePhoto();
}, [activeTab]);
  // LOAD SALES REPORT
  useEffect(() => {
    if (activeTab !== 'Sales Report') return;

    const loadSalesReport = async () => {
      setSalesLoading(true);
      setSalesError('');

      try {
        const params = new URLSearchParams({
          period: salesPeriod
        });

        if (salesStartDate) params.append('start_date', salesStartDate);
        if (salesEndDate) params.append('end_date', salesEndDate);

        const data = await api(
          `/admin/sales-report/?${params.toString()}`
        );

        setSalesReport(data);
      } catch (error) {
        setSalesError(error.message);
      } finally {
        setSalesLoading(false);
      }
    };

    loadSalesReport();
  }, [activeTab, salesPeriod, salesStartDate, salesEndDate]);

  // LOAD STORE SETTINGS
  useEffect(() => {
    if (activeTab !== 'Settings' && activeTab !== 'My Profile' && activeTab !== 'Dashboard') return;

    const loadSettings = async () => {
      setSettingsLoading(true);
      setSettingsError('');
      setSettingsMessage('');

      try {
        const data = await api('/admin/settings/');

        setStoreSettings({
          store: {
            store_name: data.store?.store_name || '',
            store_email: data.store?.store_email || '',
            store_phone: data.store?.store_phone || '',
            store_address: data.store?.store_address || '',
            currency: data.store?.currency || 'INR',
            low_stock_threshold: data.store?.low_stock_threshold ?? 5
          },
          admin: {
            first_name: data.admin?.first_name || '',
            last_name: data.admin?.last_name || '',
            email: data.admin?.email || ''
          }
        });
      } catch (error) {
        setSettingsError(error.message);
      } finally {
        setSettingsLoading(false);
      }
    };

    loadSettings();
  }, [activeTab]);

  // UPDATE STORE SETTINGS INPUTS
  const updateStoreSetting = (field, value) => {
    setStoreSettings(previous => ({
      ...previous,
      store: {
        ...previous.store,
        [field]: value
      }
    }));
  };

  // UPDATE ADMIN SETTINGS INPUTS
  const updateAdminSetting = (field, value) => {
    setStoreSettings(previous => ({
      ...previous,
      admin: {
        ...previous.admin,
        [field]: value
      }
    }));
  };

  // SAVE STORE SETTINGS
  const saveStoreSettings = async (e) => {
    e.preventDefault();
    setSettingsSaving(true);
    setSettingsError('');
    setSettingsMessage('');

    try {
      await api('/admin/settings/', {
        method: 'PUT',
       body: JSON.stringify({
  admin: storeSettings.admin
})
      });

      setSettingsMessage('Settings saved successfully!');
    } catch (error) {
      setSettingsError(error.message);
    } finally {
      setSettingsSaving(false);
    }
  };
  // HANDLE PROFILE PHOTO SELECTION
const handlePhotoChange = (e) => {
  const file = e.target.files?.[0];

  if (!file) return;

  setSelectedPhoto(file);
  setPhotoPreview(URL.createObjectURL(file));
};

// UPLOAD PROFILE PHOTO
const uploadProfilePhoto = async () => {
  if (!selectedPhoto) {
    setSettingsError('Please choose a photo first.');
    return;
  }

  setPhotoSaving(true);
  setSettingsError('');
  setSettingsMessage('');

  try {
    const formData = new FormData();
    formData.append('profile_image', selectedPhoto);

    const data = await api('/admin/profile-photo/', {
      method: 'POST',
      body: formData
    });

    setProfilePhoto(data.profile_image || '');
    setPhotoPreview(data.profile_image || '');
    setSelectedPhoto(null);
    setSettingsMessage('Profile photo uploaded successfully!');
  } catch (error) {
    setSettingsError(error.message);
  } finally {
    setPhotoSaving(false);
  }
};
  // DOWNLOAD SALES REPORT CSV
  const downloadSalesCSV = async () => {
    try {
      const params = new URLSearchParams({
        period: salesPeriod,
        export: 'csv'
      });

      if (salesStartDate) params.append('start_date', salesStartDate);
      if (salesEndDate) params.append('end_date', salesEndDate);

      const baseURL = import.meta.env.VITE_API_URL || '/api';

      const tabToken = sessionStorage.getItem('eloria_tab_token');

      const response = await fetch(
        `${baseURL}/admin/sales-report/?${params.toString()}`,
        {
          credentials: 'include',
          headers: tabToken
            ? { Authorization: `Bearer ${tabToken}` }
            : {}
        }
      );

      if (!response.ok) {
        throw new Error('Could not download sales report.');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = 'eloria-sales-report.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      setSalesError(error.message);
    }
  };
  // LOAD ORDERS
useEffect(() => {
  if (activeTab !== 'Orders') return;

  const loadOrders = async () => {
    setOrderLoading(true);
    setOrderError('');

    try {
      const params = new URLSearchParams({
        page: orderPage,
        ordering: orderOrdering
      });

      if (orderSearch.trim()) {
        params.append('search', orderSearch.trim());
      }

      if (orderStatusFilter) {
        params.append('status', orderStatusFilter);
      }

      const data = await api(`/admin/orders/?${params.toString()}`);

      setOrders(data.results || []);
      setOrderCount(data.count || 0);
    } catch (error) {
      setOrderError(error.message);
    } finally {
      setOrderLoading(false);
    }
  };

  loadOrders();
}, [
  activeTab,
  orderPage,
  orderSearch,
  orderStatusFilter,
  orderOrdering
]);

  // LOAD RETURN REQUESTS
  useEffect(() => {
    if (activeTab !== 'Return Requests') return;

    const loadReturnRequests = async () => {
      setReturnLoading(true);
      setReturnError('');

      try {
        const data = await api(
          `/admin/return-requests/?page=${returnPage}`
        );

        setReturnRequests(data.results || []);
        setReturnCount(data.count || 0);
      } catch (error) {
        setReturnError(error.message);
      } finally {
        setReturnLoading(false);
      }
    };

    loadReturnRequests();
  }, [activeTab, returnPage, returnRefresh]);
// LOAD REVIEWS
useEffect(() => {
  if (activeTab !== 'Reviews') return;

  const loadReviews = async () => {
    setReviewLoading(true);
    setReviewError('');

    try {
      const params = new URLSearchParams({
        page: reviewPage,
      });

      if (reviewSearch.trim()) {
        params.append('search', reviewSearch.trim());
      }

      const data = await api(
        `/admin/reviews/?${params.toString()}`
      );

      setReviews(data.results || []);
      setReviewCount(data.count || 0);
    } catch (error) {
      setReviewError(error.message);
    } finally {
      setReviewLoading(false);
    }
  };

  loadReviews();
}, [activeTab, reviewPage, reviewSearch]);

// LOAD CUSTOMERS
useEffect(() => {
  if (activeTab !== 'Customers') return;

  const loadCustomers = async () => {
    setCustomerLoading(true);
    setCustomerError('');

    try {
      const params = new URLSearchParams({
        page: String(customerPage),
      });

      if (customerSearch.trim()) {
        params.append('search', customerSearch.trim());
      }

      const data = await api(`/admin/users/?${params.toString()}`);

      setCustomers(data.results || []);
      setCustomerCount(data.count || 0);
    } catch (error) {
      setCustomerError(error.message);
    } finally {
      setCustomerLoading(false);
    }
  };

  loadCustomers();
}, [activeTab, customerPage, customerSearch]);

// LOAD COUPONS
useEffect(() => {
  if (activeTab !== 'Coupons') return;

  const loadCoupons = async () => {
    setCouponLoading(true);
    setCouponError('');

    try {
      const data = await api('/admin/coupons/');
      setCoupons(data.results || data);
    } catch (error) {
      setCouponError(error.message);
    } finally {
      setCouponLoading(false);
    }
  };

  loadCoupons();
}, [activeTab]);
  // LOAD OFFERS AND PRODUCTS
  useEffect(() => {
    if (activeTab !== 'Offers & Discounts') return;

    const loadOffersAndProducts = async () => {
      setOfferLoading(true);
      setOfferError('');

      try {
        const params = new URLSearchParams({
          page: String(offerPage),
        });

        if (offerSearch.trim()) {
          params.append('search', offerSearch.trim());
        }

        const offerData = await api(`/admin/offers/?${params.toString()}`);

        setOffers(offerData.results || []);
        setOfferCount(offerData.count || 0);

        // Load all products for the offer dropdown
        const firstPage = await api('/admin/products/?page=1');
        let allProducts = firstPage.results || [];

        const totalPages = Math.ceil(
          (firstPage.count || allProducts.length) / 6
        );

        for (let page = 2; page <= totalPages; page++) {
          const productData = await api(
            `/admin/products/?page=${page}`
          );
          allProducts = allProducts.concat(productData.results || []);
        }

        setOfferProducts(allProducts);
      } catch (error) {
        setOfferError(error.message);
      } finally {
        setOfferLoading(false);
      }
    };

    loadOffersAndProducts();
  }, [activeTab, offerPage, offerSearch]);
  // LOAD CATEGORIES
  useEffect(() => {
    if (activeTab !== 'Categories') return;

    const loadCategories = async () => {
      setCategoryLoading(true);
      setCategoryError('');

      try {
        const data = await api(
          `/categories/?page=${categoryPage}&search=${encodeURIComponent(categorySearch)}&ordering=-created_at`
        );

        setCategories(data.results || []);
        setCategoryCount(data.count || 0);
      } catch (error) {
        setCategoryError(error.message);
      } finally {
        setCategoryLoading(false);
      }
    };

    loadCategories();
  }, [activeTab, categoryPage, categorySearch]);

  // LOAD PRODUCTS
  useEffect(() => {
    if (activeTab !== 'Products') return;

    const loadProducts = async () => {
      setProductLoading(true);
      setProductError('');

      try {
        const data = await api(
          `/admin/products/?page=${productPage}&search=${encodeURIComponent(productSearch)}&ordering=created_at`
        );

        setProducts(data.results || []);
        setProductCount(data.count || 0);
      } catch (error) {
        setProductError(error.message);
      } finally {
        setProductLoading(false);
      }
    };

    loadProducts();
  }, [activeTab, productPage, productSearch]);

  // LOAD CATEGORIES FOR PRODUCT FORM
  useEffect(() => {
    if (activeTab !== 'Products') return;

    const loadProductCategories = async () => {
      try {
        const data = await api('/categories/?page=1&ordering=name');
        setProductCategories(data.results || []);
      } catch (error) {
        setProductError(error.message);
      }
    };

    loadProductCategories();
  }, [activeTab]);

  // CATEGORY FUNCTIONS
  const openAddCategory = () => {
    setEditingCategory(null);
    setCategoryName('');
    setCategoryDescription('');
    setCategoryError('');
    setShowCategoryForm(true);
  };

  const openEditCategory = (category) => {
    setEditingCategory(category);
    setCategoryName(category.name);
    setCategoryDescription(category.description || '');
    setCategoryError('');
    setShowCategoryForm(true);
  };

  // ADD OR UPDATE CATEGORY
  const saveCategory = async (e) => {
    e.preventDefault();
    setCategoryError('');

    try {
      const payload = {
        name: categoryName,
        description: categoryDescription
      };

      if (editingCategory) {
        await api(`/categories/${editingCategory.id}/`, {
          method: 'PATCH',
          body: JSON.stringify(payload)
        });
      } else {
        await api('/categories/', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
      }

      setShowCategoryForm(false);
      setEditingCategory(null);
      setCategoryName('');
      setCategoryDescription('');
      setCategoryPage(1);

      const data = await api(
        `/categories/?page=1&search=${encodeURIComponent(categorySearch)}&ordering=-created_at`
      );

      setCategories(data.results || []);
      setCategoryCount(data.count || 0);
    } catch (error) {
      setCategoryError(error.message);
    }
  };

  // DELETE CATEGORY (SOFT DELETE)
  const deleteCategory = async (categoryId) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this category?'
    );

    if (!confirmed) return;

    try {
      await api(`/categories/${categoryId}/delete/`, {
        method: 'DELETE'
      });

      const data = await api(
        `/categories/?page=${categoryPage}&search=${encodeURIComponent(categorySearch)}&ordering=-created_at`
      );

      setCategories(data.results || []);
      setCategoryCount(data.count || 0);
    } catch (error) {
      setCategoryError(error.message);
    }
  };

  // LOAD DELETED CATEGORIES
  const loadDeletedCategories = async () => {
    setDeletedCategoryLoading(true);

    try {
      const data = await api('/admin/categories/deleted/');
      setDeletedCategories(data.results || []);
    } catch (error) {
      setCategoryError(error.message);
    } finally {
      setDeletedCategoryLoading(false);
    }
  };

  // RESTORE CATEGORY
  const restoreCategory = async (categoryId) => {
    const confirmed = window.confirm(
      'Do you want to restore this category?'
    );

    if (!confirmed) return;

    try {
      await api(`/admin/categories/${categoryId}/restore/`, {
        method: 'POST'
      });

      await loadDeletedCategories();

      const data = await api(
        `/categories/?page=${categoryPage}&search=${encodeURIComponent(categorySearch)}&ordering=-created_at`
      );

      setCategories(data.results || []);
      setCategoryCount(data.count || 0);

      alert('Category restored successfully!');
    } catch (error) {
      setCategoryError(error.message);
    }
  };

  const clearCategorySearch = () => {
    setCategorySearch('');
    setCategoryPage(1);
  };

  // UPDATE ORDER STATUS
const updateOrderStatus = async (orderId, newStatus) => {
  try {
    await api(`/admin/orders/${orderId}/`, {
      method: 'PATCH',
      body: JSON.stringify({ status: newStatus })
    });

    const params = new URLSearchParams({
      page: orderPage,
      ordering: orderOrdering
    });

    if (orderSearch.trim()) {
      params.append('search', orderSearch.trim());
    }

    if (orderStatusFilter) {
      params.append('status', orderStatusFilter);
    }

    const data = await api(`/admin/orders/?${params.toString()}`);

    setOrders(data.results || []);
    setOrderCount(data.count || 0);
    setOrderError('');

    alert('Order status updated successfully!');
  } catch (error) {
    setOrderError(error.message);
  }
};
  
  // RESET COUPON FORM
  const resetCouponForm = () => {
    setCouponCode('');
    setCouponDiscountType('Percentage');
    setCouponDiscountValue('');
    setCouponMinimumAmount('0');
    setCouponMaximumDiscount('');
    setCouponValidFrom('');
    setCouponValidUntil('');
    setCouponUsageLimit('');
    setCouponIsActive(true);
    setEditingCoupon(null);
    setShowCouponForm(false);
  };

  // EDIT COUPON
  const editCoupon = (coupon) => {
    const toLocalDateTime = (value) => {
      const date = new Date(value);
      date.setMinutes(
        date.getMinutes() - date.getTimezoneOffset()
      );
      return date.toISOString().slice(0, 16);
    };

    setEditingCoupon(coupon);
    setCouponCode(coupon.code);
    setCouponDiscountType(coupon.discount_type);
    setCouponDiscountValue(coupon.discount_value);
    setCouponMinimumAmount(coupon.minimum_order_amount);
    setCouponMaximumDiscount(coupon.maximum_discount || '');
    setCouponValidFrom(toLocalDateTime(coupon.valid_from));
    setCouponValidUntil(toLocalDateTime(coupon.valid_until));
    setCouponUsageLimit(coupon.usage_limit ?? '');
    setCouponIsActive(coupon.is_active);
    setShowCouponForm(true);
  };

  // SAVE COUPON
  const saveCoupon = async () => {
    if (
      !couponCode.trim() ||
      !couponDiscountValue ||
      !couponValidFrom ||
      !couponValidUntil
    ) {
      alert('Please fill all required fields.');
      return;
    }

    const payload = {
      code: couponCode.trim().toUpperCase(),
      discount_type: couponDiscountType,
      discount_value: couponDiscountValue,
      minimum_order_amount: couponMinimumAmount || '0',
      maximum_discount: couponMaximumDiscount || null,
      valid_from: new Date(couponValidFrom).toISOString(),
      valid_until: new Date(couponValidUntil).toISOString(),
      usage_limit: couponUsageLimit || null,
      is_active: couponIsActive
    };

    try {
      const url = editingCoupon
        ? `/admin/coupons/${editingCoupon.id}/`
        : '/admin/coupons/';

      await api(url, {
        method: editingCoupon ? 'PATCH' : 'POST',
        body: JSON.stringify(payload)
      });

      const data = await api('/admin/coupons/');
      setCoupons(data.results || data);

      resetCouponForm();
      alert('Coupon saved successfully!');
    } catch (error) {
      setCouponError(error.message);
      alert(error.message);
    }
  };

  // DELETE COUPON
  const deleteCoupon = async (couponId) => {
    if (!window.confirm('Are you sure you want to delete this coupon?')) {
      return;
    }

    try {
      await api(`/admin/coupons/${couponId}/`, {
        method: 'DELETE'
      });

      const data = await api('/admin/coupons/');
      setCoupons(data.results || data);

      alert('Coupon deleted successfully!');
    } catch (error) {
      setCouponError(error.message);
      alert(error.message);
    }
  };

    // CONVERT DATE TO LOCAL DATETIME INPUT
  const toLocalDateTime = (value) => {
    const date = new Date(value);
    date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
    return date.toISOString().slice(0, 16);
  };

  // RESET OFFER FORM
  const resetOfferForm = () => {
    setOfferName('');
    setOfferProduct('');
    setOfferDiscountType('Percentage');
    setOfferDiscountValue('');
    setOfferValidFrom('');
    setOfferValidUntil('');
    setOfferIsActive(true);
    setEditingOffer(null);
    setShowOfferForm(false);
    setOfferError('');
  };

  // EDIT OFFER
  const editOffer = (offer) => {
    setEditingOffer(offer);
    setOfferName(offer.name);
    setOfferProduct(String(offer.product));
    setOfferDiscountType(offer.discount_type);
    setOfferDiscountValue(offer.discount_value);
    setOfferValidFrom(toLocalDateTime(offer.valid_from));
    setOfferValidUntil(toLocalDateTime(offer.valid_until));
    setOfferIsActive(offer.is_active);
    setOfferError('');
    setShowOfferForm(true);
  };

  // SAVE OFFER
  const saveOffer = async (e) => {
    e.preventDefault();
    setOfferError('');

    if (
      !offerName.trim() ||
      !offerProduct ||
      !offerDiscountValue ||
      !offerValidFrom ||
      !offerValidUntil
    ) {
      setOfferError('Please fill all required fields.');
      return;
    }

    const payload = {
      name: offerName.trim(),
      product: Number(offerProduct),
      discount_type: offerDiscountType,
      discount_value: offerDiscountValue,
      valid_from: new Date(offerValidFrom).toISOString(),
      valid_until: new Date(offerValidUntil).toISOString(),
      is_active: offerIsActive,
    };

    try {
      const url = editingOffer
        ? `/admin/offers/${editingOffer.id}/`
        : '/admin/offers/';

      await api(url, {
        method: editingOffer ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
      });

      const data = await api(
        `/admin/offers/?page=${offerPage}&search=${encodeURIComponent(offerSearch)}`
      );

      setOffers(data.results || []);
      setOfferCount(data.count || 0);

      resetOfferForm();
      alert(editingOffer ? 'Offer updated successfully!' : 'Offer created successfully!');
    } catch (error) {
      setOfferError(error.message);
    }
  };

  // DELETE OFFER
  const deleteOffer = async (offerId) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this offer?'
    );

    if (!confirmed) return;

    try {
      await api(`/admin/offers/${offerId}/`, {
        method: 'DELETE',
      });

      const data = await api(
        `/admin/offers/?page=${offerPage}&search=${encodeURIComponent(offerSearch)}`
      );

      setOffers(data.results || []);
      setOfferCount(data.count || 0);

      alert('Offer deleted successfully!');
    } catch (error) {
      setOfferError(error.message);
    }
  };

  // TOGGLE OFFER STATUS
  const toggleOfferStatus = async (offer) => {
    try {
      await api(`/admin/offers/${offer.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({
          is_active: !offer.is_active,
        }),
      });

      const data = await api(
        `/admin/offers/?page=${offerPage}&search=${encodeURIComponent(offerSearch)}`
      );

      setOffers(data.results || []);
      setOfferCount(data.count || 0);
    } catch (error) {
      setOfferError(error.message);
    }
  };
// PRODUCT FUNCTIONS
const openAddProduct = () => {
  setEditingProduct(null);
  setProductName('');
  setProductDescription('');
  setProductPrice('');
  setProductCategory('');
  setProductStock('');
   setVariant50Price('');
setVariant50Stock('');
setVariant100Price('');
setVariant100Stock('');
  setProductPublished(true);
  setProductImages([]);

  // VARIANT VALUES RESET
  setVariant50Price('');
  setVariant50Stock('');
  setVariant100Price('');
  setVariant100Stock('');

  setProductError('');
  setShowProductForm(true);
};

const openEditProduct = (product) => {
  setEditingProduct(product);
  setProductName(product.name);
  setProductDescription(product.description || '');
  setProductPrice(product.price);
  setProductCategory(String(product.category));
  setProductStock(product.stock);
  setProductPublished(product.is_published);
  setProductImages([]);

  // LOAD EXISTING VARIANTS
  const variants = product.variants || [];

  const variant50 = variants.find(v => v.size === '50ml');
  const variant100 = variants.find(v => v.size === '100ml');

  setVariant50Price(variant50?.price ?? product.price ?? '');
  setVariant50Stock(variant50?.stock ?? product.stock ?? '');

  setVariant100Price(variant100?.price ?? '');
  setVariant100Stock(variant100?.stock ?? '');

  setProductError('');
  setShowProductForm(true);
};

  // ADD OR UPDATE PRODUCT
  const saveProduct = async (e) => {
    e.preventDefault();
    setProductError('');

    try {
      const formData = new FormData();

      formData.append('name', productName);
      formData.append('description', productDescription);
      formData.append('price', productPrice);
      formData.append('category', productCategory);
      formData.append('stock', productStock);
      formData.append('variants', JSON.stringify([
  {
    size: '50ml',
    price: variant50Price,
    stock: variant50Stock,
    is_active: true
  },
  {
    size: '100ml',
    price: variant100Price,
    stock: variant100Stock,
    is_active: true
  }
]));
      formData.append('is_published', String(productPublished));

      productImages.forEach((image) => {
        formData.append('images', image);
      });

      const url = editingProduct
        ? `/admin/products/${editingProduct.id}/`
        : '/admin/products/';

      await api(url, {
        method: editingProduct ? 'PATCH' : 'POST',
        body: formData
      });

      alert(
        editingProduct
          ? 'Product updated successfully!'
          : 'Product added successfully!'
      );

      setShowProductForm(false);
      setEditingProduct(null);
      setProductName('');
      setProductDescription('');
      setProductPrice('');
      setProductCategory('');
      setProductStock('');
      setVariant50Price('');
      setVariant50Stock('');
      setVariant100Price('');
      setVariant100Stock('');
      setProductPublished(true);
      setProductImages([]);

      const data = await api(
        `/admin/products/?page=${productPage}&search=${encodeURIComponent(productSearch)}&ordering=created_at`
      );

      setProducts(data.results || []);
      setProductCount(data.count || 0);
    } catch (error) {
      setProductError(error.message);
    }
  };

  // DELETE PRODUCT (SOFT DELETE)
  const deleteProduct = async (productId) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this product?'
    );

    if (!confirmed) return;

    try {
      await api(`/admin/products/${productId}/delete/`, {
        method: 'DELETE'
      });

      const data = await api(
        `/admin/products/?page=${productPage}&search=${encodeURIComponent(productSearch)}&ordering=created_at`
      );

      setProducts(data.results || []);
      setProductCount(data.count || 0);

      alert('Product deleted successfully!');
    } catch (error) {
      setProductError(error.message);
    }
  };

  // LOAD DELETED PRODUCTS
  const loadDeletedProducts = async () => {
    setDeletedProductLoading(true);

    try {
      const data = await api('/admin/products/deleted/');
      setDeletedProducts(data.results || []);
    } catch (error) {
      setProductError(error.message);
    } finally {
      setDeletedProductLoading(false);
    }
  };

  // RESTORE PRODUCT
  const restoreProduct = async (productId) => {
    const confirmed = window.confirm(
      'Do you want to restore this product?'
    );

    if (!confirmed) return;

    try {
      await api(`/admin/products/${productId}/restore/`, {
        method: 'POST'
      });

      await loadDeletedProducts();

      const data = await api(
        `/admin/products/?page=${productPage}&search=${encodeURIComponent(productSearch)}&ordering=created_at`
      );

      setProducts(data.results || []);
      setProductCount(data.count || 0);

      alert('Product restored successfully!');
    } catch (error) {
      setProductError(error.message);
    }
  };

  // DELETE SINGLE PRODUCT IMAGE
  const deleteProductImage = async (imageId) => {
    const confirmed = window.confirm(
      'Are you sure you want to remove this image?'
    );

    if (!confirmed) return;

    try {
      await api(`/admin/product-images/${imageId}/delete/`, {
        method: 'DELETE'
      });

      setEditingProduct((previous) => ({
        ...previous,
        images: previous.images.filter(
          (image) => image.id !== imageId
        )
      }));

      setProducts((previous) =>
        previous.map((product) =>
          product.id === editingProduct.id
            ? {
                ...product,
                images: product.images.filter(
                  (image) => image.id !== imageId
                )
              }
            : product
        )
      );

      alert('Image removed successfully!');
    } catch (error) {
      setProductError(error.message);
    }
  };
  // HANDLE RETURN REQUEST
  const handleReturnAction = async (orderId, action) => {
  const confirmed = window.confirm(
    `Are you sure you want to ${action} this return request?`
  );

  if (!confirmed) return;

  try {
    await api(`/admin/return-requests/${orderId}/`, {
      method: 'POST',
      body: JSON.stringify({ action })
    });

    setReturnRefresh(prev => prev + 1);
  } catch (error) {
    setReturnError(error.message);
  }
};

// DELETE RETURN REQUEST
const handleDeleteReturn = async (orderId) => {
  const confirmed = window.confirm(
    'Are you sure you want to delete this return request?'
  );

  if (!confirmed) return;

  try {
    await api(`/admin/return-requests/${orderId}/`, {
      method: 'DELETE'
    });

    setReturnRefresh(prev => prev + 1);
  } catch (error) {
    setReturnError(error.message);
  }
};

  // DELETE CUSTOMER REVIEW
const deleteReview = async (reviewId) => {
  const confirmed = window.confirm(
    'Are you sure you want to delete this review?'
  );

  if (!confirmed) return;

  try {
    await api(`/admin/reviews/${reviewId}/`, {
      method: 'DELETE',
    });

    const params = new URLSearchParams({
      page: reviewPage,
    });

    if (reviewSearch.trim()) {
      params.append('search', reviewSearch.trim());
    }

    const data = await api(
      `/admin/reviews/?${params.toString()}`
    );

    setReviews(data.results || []);
    setReviewCount(data.count || 0);
    setReviewError('');

    alert('Review deleted successfully!');
  } catch (error) {
    setReviewError(error.message);
  }
};
  // BLOCK OR UNBLOCK CUSTOMER
const toggleCustomerBlock = async (customer) => {
  const newBlockedStatus = !customer.is_blocked;

  const confirmed = window.confirm(
    `Are you sure you want to ${newBlockedStatus ? 'block' : 'unblock'} this customer?`
  );

  if (!confirmed) return;

  try {
    await api(`/admin/users/${customer.id}/block/`, {
      method: 'POST',
      body: JSON.stringify({
        blocked: newBlockedStatus,
      }),
    });

    setCustomers((previous) =>
      previous.map((item) =>
        item.id === customer.id
          ? { ...item, is_blocked: newBlockedStatus }
          : item
      )
    );

    alert('Customer updated successfully!');
  } catch (error) {
    setCustomerError(error.message);
  }
};
  return (
    <div className="admin-dashboard">

      {/* LEFT SIDEBAR */}
      <aside className="admin-sidebar">
        <div className="admin-sidebar-brand">
          MAISON ELORIA
          <small>ADMINISTRATION</small>
        </div>

        <nav className="admin-sidebar-menu">
          {menuItems.map((item, index) => (
            <button
              key={item}
              className={activeTab === item ? 'active' : ''}
              onClick={() => setActiveTab(item)}
            >
              <span>
               {['▦', '▣', '▤', '▧', '↩', '♙', '☆', '◇', '◈', '▥', '♙'][index]}
              </span>
              {item}
            </button>
          ))}
        </nav>

        <div className="admin-sidebar-bottom">
 <button
     type="button"
     onClick={onSignOut}
>
  ↪ Sign Out
</button>
</div>
</aside>

      {/* MAIN CONTENT */}
      <main className="admin-main">

        <header className="admin-main-header">
          <div>
            <span className="eyebrow">MAISON ELORIA / ADMIN</span>
            <h1>{activeTab}</h1>
            <p>{descriptions[activeTab]}</p>
          </div>
        </header>

                {/* DASHBOARD */}
        {activeTab === 'Dashboard' && (
          <>
              <div className="admin-welcome-header">
  <div>
    <h2>Welcome Back, {storeSettings?.admin?.first_name || 'Admin'}!</h2>
    <p>Welcome to your Eloria Admin Dashboard</p>
  </div>

  <div className="admin-welcome-profile">
    {photoPreview ? (
      <img src={photoPreview} alt="Admin" />
    ) : (
      <div className="admin-welcome-placeholder">A</div>
    )}
  </div>
</div>
            {dashboardError && <p style={{ color: 'red' }}>{dashboardError}</p>}

            {dashboardLoading ? (
              <p>Loading dashboard...</p>
            ) : dashboard && (
              <>
                <div className="admin-stats-grid">
                  <div className="admin-stat-card">
                    <span>Total Products</span>
                    <h2>{dashboard.total_products ?? 0}</h2>
                  </div>

                  <div className="admin-stat-card">
                    <span>Total Orders</span>
                    <h2>{dashboard.total_orders ?? 0}</h2>
                  </div>

                  <div className="admin-stat-card">
                    <span>Total Customers</span>
                    <h2>{dashboard.total_customers ?? 0}</h2>
                  </div>

                  <div className="admin-stat-card">
                    <span>Low Stock Alerts</span>
                    <h2>{dashboard.low_stock_count ?? 0}</h2>
                  </div>
                </div>

                <div className="admin-panel">
                  <h2>Low Stock Products</h2>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Stock</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.low_stock_products?.length ? (
                          dashboard.low_stock_products.map(product => (
                            <tr key={product.id}>
                              <td>{product.name}</td>
                              <td>{product.stock}</td>
                            </tr>
                          ))
                        ) : (
                          <tr><td colSpan="2">No low stock products.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="admin-panel">
                  <h2>Recent Orders</h2>
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Customer</th>
                          <th>Total</th>
                          <th>Status</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dashboard.recent_orders?.length ? (
                          dashboard.recent_orders.map(order => (
                            <tr key={order.id}>
                              <td>#{order.id}</td>
                              <td>{order.user}</td>
                              <td>₹{order.total_amount}</td>
                              <td>{order.status}</td>
                              <td>
                                {order.created_at
                                  ? new Date(order.created_at).toLocaleDateString()
                                  : '-'}
                              </td>
                            </tr>
                          ))
                        ) : (
                          <tr><td colSpan="5">No recent orders.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </>
        )}
        {/* CATEGORIES MANAGEMENT */}
        {activeTab === 'Categories' && (
          <div className="admin-panel admin-category-panel">

            <div className="admin-category-stats">
              <div className="admin-category-stat">
                <span>Total Categories</span>
                <h2>{categoryCount}</h2>
              </div>
            </div>

            <div className="admin-toolbar">
              <input
                type="text"
                placeholder="Search categories..."
                value={categorySearch}
                onChange={(e) => {
                  setCategorySearch(e.target.value);
                  setCategoryPage(1);
                }}
              />

              <button type="button" onClick={clearCategorySearch}>
                Clear
              </button>

              <button
                className="admin-action-button"
                onClick={openAddCategory}
              >
                + Add Category
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextState = !showDeletedCategories;
                  setShowDeletedCategories(nextState);

                  if (nextState) {
                    loadDeletedCategories();
                  }
                }}
              >
                {showDeletedCategories
                  ? 'Hide Deleted Categories'
                  : 'View Deleted Categories'}
              </button>
            </div>

            {categoryError && (
              <p style={{ color: 'red' }}>{categoryError}</p>
            )}

            {showCategoryForm && (
              <form className="admin-form" onSubmit={saveCategory}>
                <h2>
                  {editingCategory ? 'Edit Category' : 'Add Category'}
                </h2>

                <label>
                  Category Name
                  <input
                    value={categoryName}
                    onChange={(e) => setCategoryName(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Description
                  <textarea
                    value={categoryDescription}
                    onChange={(e) => setCategoryDescription(e.target.value)}
                  />
                </label>

                <div>
                  <button className="admin-action-button" type="submit">
                    Save Category
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCategoryForm(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <h2>Category List</h2>

            {categoryLoading ? (
              <p>Loading categories...</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Name</th>
                      <th>Description</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {categories.length === 0 ? (
                      <tr>
                        <td colSpan="4">No categories found.</td>
                      </tr>
                    ) : (
                      categories.map((category) => (
                        <tr key={category.id}>
                          <td>{category.id}</td>
                          <td>{category.name}</td>
                          <td>{category.description}</td>
                          <td>
                            <button
                              onClick={() => openEditCategory(category)}
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => deleteCategory(category.id)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{
              display: 'flex',
              gap: '12px',
              alignItems: 'center',
              marginTop: '20px'
            }}>
              <button
                disabled={categoryPage <= 1}
                onClick={() => setCategoryPage((page) => page - 1)}
              >
                Previous
              </button>

              <span>
                Page {categoryPage} of {Math.max(1, Math.ceil(categoryCount / 6))}
              </span>

              <button
                disabled={
                  categoryPage >= Math.ceil(categoryCount / 6) ||
                  categoryCount === 0
                }
                onClick={() => setCategoryPage((page) => page + 1)}
              >
                Next
              </button>
            </div>

            {/* DELETED CATEGORIES TABLE */}
            {showDeletedCategories && (
              <div style={{ marginTop: '30px' }}>
                <h2>Deleted Categories</h2>

                {deletedCategoryLoading ? (
                  <p>Loading deleted categories...</p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Name</th>
                          <th>Description</th>
                          <th>Action</th>
                        </tr>
                      </thead>

                      <tbody>
                        {deletedCategories.length === 0 ? (
                          <tr>
                            <td colSpan="4">No deleted categories found.</td>
                          </tr>
                        ) : (
                          deletedCategories.map((category) => (
                            <tr key={category.id}>
                              <td>{category.id}</td>
                              <td>{category.name}</td>
                              <td>{category.description}</td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => restoreCategory(category.id)}
                                >
                                  Restore
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* PRODUCTS MANAGEMENT */}
        {activeTab === 'Products' && (
          <div className="admin-panel">

            <div className="admin-toolbar">
              <input
                type="text"
                placeholder="Search products..."
                value={productSearch}
                onChange={(e) => {
                  setProductSearch(e.target.value);
                  setProductPage(1);
                }}
              />

              <button
                type="button"
                onClick={() => {
                  setProductSearch('');
                  setProductPage(1);
                }}
              >
                Clear
              </button>

              <button
                className="admin-action-button"
                type="button"
                onClick={openAddProduct}
              >
                + Add Product
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextState = !showDeletedProducts;
                  setShowDeletedProducts(nextState);

                  if (nextState) {
                    loadDeletedProducts();
                  }
                }}
              >
                {showDeletedProducts
                  ? 'Hide Deleted Products'
                  : 'View Deleted Products'}
              </button>
            </div>

            {productError && (
              <p style={{ color: 'red' }}>{productError}</p>
            )}

            {/* PRODUCT FORM */}
            {showProductForm && (
              <form className="admin-form" onSubmit={saveProduct}>
                <h2>
                  {editingProduct ? 'Edit Product' : 'Add Product'}
                </h2>

                <label>
                  Product Name
                  <input
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Description
                  <textarea
                    value={productDescription}
                    onChange={(e) => setProductDescription(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Price
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={productPrice}
                    onChange={(e) => setProductPrice(e.target.value)}
                    required
                  />
                </label>

                <label>
                  Category
                  <select
                    value={productCategory}
                    onChange={(e) => setProductCategory(e.target.value)}
                    required
                  >
                    <option value="">Select Category</option>
                    {productCategories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Stock
                  <input
                    type="number"
                    min="0"
                    value={productStock}
                    onChange={(e) => setProductStock(e.target.value)}
                    required
                  />
                </label>
                <div className="variant-form-section">
  <h3>Product Variants</h3>

  <h4>50ml</h4>
  <label>
    50ml Price (₹)
    <input
      type="number"
      min="0"
      step="0.01"
      value={variant50Price}
      onChange={(e) => setVariant50Price(e.target.value)}
      required
    />
  </label>

  <label>
    50ml Stock
    <input
      type="number"
      min="0"
      value={variant50Stock}
      onChange={(e) => setVariant50Stock(e.target.value)}
      required
    />
  </label>

  <h4>100ml</h4>
  <label>
    100ml Price (₹)
    <input
      type="number"
      min="0"
      step="0.01"
      value={variant100Price}
      onChange={(e) => setVariant100Price(e.target.value)}
      required
    />
  </label>

  <label>
    100ml Stock
    <input
      type="number"
      min="0"
      value={variant100Stock}
      onChange={(e) => setVariant100Stock(e.target.value)}
      required
    />
  </label>
</div>

                <label>
  Product Images
  <input
    type="file"
    accept="image/*"
    multiple
    onChange={handleProductImageSelection}
  />
</label>   
       {cropOpen && cropQueue[cropIndex] && (
  <div className="product-crop-overlay">
    <div className="product-crop-modal">
      <h3>Crop Product Image</h3>

      <p>
        Image {cropIndex + 1} of {cropQueue.length}
      </p>

      <div className="product-crop-area">
        <Cropper
          image={cropQueue[cropIndex].url}
          crop={crop}
          zoom={zoom}
          aspect={1}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={handleCropComplete}
        />
      </div>

      <label className="product-crop-zoom">
        Zoom Image
        <input
          type="range"
          min="1"
          max="3"
          step="0.1"
          value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))}
        />
      </label>

      <div className="product-crop-actions">
        <button
          type="button"
          onClick={handleCancelProductCrop}
        >
          Cancel
        </button>

        <button
          type="button"
          onClick={handleConfirmProductCrop}
          disabled={!croppedAreaPixels}
        >
          {cropIndex === cropQueue.length - 1
            ? 'Finish Cropping'
            : 'Next Image'}
        </button>
      </div>
    </div>
  </div>
)}

                {editingProduct && (
                  <div>
                    <p>
                      Existing Images: {editingProduct.images?.length || 0}
                    </p>

                    <div style={{
                      display: 'flex',
                      gap: '12px',
                      flexWrap: 'wrap',
                      marginBottom: '15px'
                    }}>
                      {editingProduct.images?.map((image) => (
                        <div
                          key={image.id}
                          style={{
                            position: 'relative',
                            width: '100px'
                          }}
                        >
                          <img
                            src={image.image}
                            alt="Product"
                            style={{
                              width: '100px',
                              height: '100px',
                              objectFit: 'cover',
                              border: '1px solid #ddd'
                            }}
                          />

                          <button
                            type="button"
                            onClick={() => deleteProductImage(image.id)}
                            style={{
                              position: 'absolute',
                              top: '3px',
                              right: '3px',
                              background: '#8b2525',
                              color: 'white',
                              border: 'none',
                              borderRadius: '50%',
                              width: '25px',
                              height: '25px',
                              cursor: 'pointer'
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>

                    <p>Select additional images if needed.</p>
                  </div>
                )}

                <label>
                  Publication Status
                  <select
                    value={productPublished ? 'true' : 'false'}
                    onChange={(e) =>
                      setProductPublished(e.target.value === 'true')
                    }
                  >
                    <option value="true">Published</option>
                    <option value="false">Unpublished</option>
                  </select>
                </label>

                <div>
                  <button
                    className="admin-action-button"
                    type="submit"
                  >
                    {editingProduct ? 'Update Product' : 'Save Product'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowProductForm(false);
                      setEditingProduct(null);
                      setProductError('');
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <h2>Product List</h2>

            {productLoading ? (
              <p>Loading products...</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Product Name</th>
                      <th>Price</th>
                      <th>Category</th>
                      <th>Stock</th>
                      <th>Images</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {products.length === 0 ? (
                      <tr>
                        <td colSpan="8">No products found.</td>
                      </tr>
                    ) : (
                      products.map((product) => (
                        <tr key={product.id}>
                          <td>{product.id}</td>
                          <td>{product.name}</td>
                          <td>₹{product.price}</td>
                          <td>
                            {productCategories.find(
                              (category) => category.id === product.category
                            )?.name || product.category}
                          </td>
                          <td>{product.stock}</td>
                          <td>
  <div className="admin-product-thumbnail">
    {product.images?.length > 0 ? (
      <img
        src={
          typeof product.images[0] === 'string'
            ? product.images[0]
            : product.images[0]?.image ||
              product.images[0]?.image_url ||
              product.images[0]?.url
        }
        alt={product.name}
      />
    ) : (
      <span>No image</span>
    )}
  </div>
</td>
                          <td>
                            {product.is_published ? 'Published' : 'Unpublished'}
                          </td>
                          <td>
                            <button
                              type="button"
                              onClick={() => openEditProduct(product)}
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              onClick={() => deleteProduct(product.id)}
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}

            <div style={{
              display: 'flex',
              gap: '12px',
              alignItems: 'center',
              marginTop: '20px'
            }}>
              <button
                disabled={productPage <= 1}
                onClick={() => setProductPage((page) => page - 1)}
              >
                Previous
              </button>

              <span>
                Page {productPage} of {Math.max(1, Math.ceil(productCount / 6))}
              </span>

              <button
                disabled={
                  productPage >= Math.ceil(productCount / 6) ||
                  productCount === 0
                }
                onClick={() => setProductPage((page) => page + 1)}
              >
                Next
              </button>
            </div>

            {/* DELETED PRODUCTS TABLE */}
            {showDeletedProducts && (
              <div style={{ marginTop: '30px' }}>
                <h2>Deleted Products</h2>

                {deletedProductLoading ? (
                  <p>Loading deleted products...</p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>ID</th>
                          <th>Product Name</th>
                          <th>Price</th>
                          <th>Category</th>
                          <th>Stock</th>
                          <th>Action</th>
                        </tr>
                      </thead>

                      <tbody>
                        {deletedProducts.length === 0 ? (
                          <tr>
                            <td colSpan="6">No deleted products found.</td>
                          </tr>
                        ) : (
                          deletedProducts.map((product) => (
                            <tr key={product.id}>
                              <td>{product.id}</td>
                              <td>{product.name}</td>
                              <td>₹{product.price}</td>
                              <td>
                                {product.category_name || product.category}
                              </td>
                              <td>{product.stock}</td>
                              <td>
                                <button
                                  type="button"
                                  onClick={() => restoreProduct(product.id)}
                                >
                                  Restore
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ORDERS MANAGEMENT */}
        {activeTab === 'Orders' && (
          <div className="admin-panel">
            <h2>Customer Orders</h2>
            {/* ORDER SEARCH AND FILTERS */}
<div className="admin-toolbar">

  <input
    type="text"
    placeholder="Search customer or status..."
    value={orderSearch}
    onChange={(e) => {
      setOrderSearch(e.target.value);
      setOrderPage(1);
    }}
  />

  <select
    value={orderStatusFilter}
    onChange={(e) => {
      setOrderStatusFilter(e.target.value);
      setOrderPage(1);
    }}
  >
    <option value="">All Orders</option>
    <option value="Pending">Pending</option>
    <option value="Confirmed">Confirmed</option>
    <option value="Shipped">Shipped</option>
    <option value="Out for Delivery">Out for Delivery</option>
    <option value="Delivered">Delivered</option>
    <option value="Cancelled">Cancelled</option>
  </select>

  <select
    value={orderOrdering}
    onChange={(e) => {
      setOrderOrdering(e.target.value);
      setOrderPage(1);
    }}
  >
    <option value="-created_at">Newest First</option>
    <option value="created_at">Oldest First</option>
    <option value="-total_amount">Highest Amount</option>
    <option value="total_amount">Lowest Amount</option>
  </select>

  <button
    type="button"
    onClick={() => {
      setOrderSearch('');
      setOrderStatusFilter('');
      setOrderOrdering('-created_at');
      setOrderPage(1);
    }}
  >
    Clear Filters
  </button>

</div>
    
            {orderError && (
              <p style={{ color: 'red' }}>{orderError}</p>
            )}

            {orderLoading ? (
              <p>Loading orders...</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Order ID</th>
                      <th>Customer</th>
                      <th>Address</th>
                      <th>Products</th>
                      <th>Total</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                     <tbody>
  {orders.length === 0 ? (
    <tr>
      <td colSpan="8">No orders found.</td>
    </tr>
  ) : (
    orders.map((order) => (
      <tr key={order.id}>
        <td>#{order.id}</td>

        <td>{order.user}</td>

        <td>{order.address}</td>

        
         <td>
  {order.items?.map((item, index) => (
    <div key={index}>
      <strong>{item.product_name}</strong>
      {item.variant_size && (
        <span> ({item.variant_size})</span>
      )}
      {' × '}{item.quantity}
      <br />
      <small>
        ₹{Number(item.unit_price).toFixed(2)} each
      </small>
    </div>
  ))}
</td>

<td>₹{Number(order.total_amount).toFixed(2)}</td>

<td>
  {new Date(order.created_at).toLocaleDateString()}
</td>
        <td>
          <select
            value={order.status}
            onChange={(e) =>
              updateOrderStatus(order.id, e.target.value)
            }
          >
            <option value="Pending">Pending</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Shipped">Shipped</option>
            <option value="Out for Delivery">Out for Delivery</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </td>

        <td>
          <button
            type="button"
            onClick={async () => {
              try {
                const data = await api(`/admin/orders/${order.id}/`);
                setSelectedOrder(data);
              } catch (error) {
                setOrderError(error.message);
              }
            }}
          >
            View Details
          </button>
        </td>
      </tr>
    ))
  )}
</tbody>
                </table>
              </div>
            )}

            <div style={{
              display: 'flex',
              gap: '12px',
              alignItems: 'center',
              marginTop: '20px'
            }}>
              <button
                disabled={orderPage <= 1}
                onClick={() => setOrderPage(page => page - 1)}
              >
                Previous
              </button>

              <span>
                Page {orderPage} of {Math.max(1, Math.ceil(orderCount / 6))}
              </span>

              <button
                disabled={
                  orderPage >= Math.ceil(orderCount / 6) ||
                  orderCount === 0
                }
                onClick={() => setOrderPage(page => page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        )}
 
{/* RETURN REQUESTS MANAGEMENT */}
{activeTab === 'Return Requests' && (
  <div className="admin-panel">
    <h2>Customer Return Requests</h2>

    {returnError && (
      <p style={{ color: 'red' }}>{returnError}</p>
    )}

    {returnLoading ? (
      <p>Loading return requests...</p>
    ) : (
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Customer</th>
              <th>Products</th>
              <th>Return Reason</th>
              <th>Order Total</th>
              <th>Return Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
  {returnRequests.length === 0 ? (
    <tr>
      <td colSpan="7">
        No return requests found.
      </td>
    </tr>
  ) : (
    returnRequests.map((order) => (
      <tr key={order.id}>
        <td>#{order.id}</td>

        <td>
          {order.customer_name || order.user_name || `Customer #${order.user}`}
        </td>

        <td>
          {order.items?.map((item, index) => (
            <div key={index}>
              {item.product_name} × {item.quantity}
            </div>
          ))}
        </td>

        <td>{order.return_reason}</td>

        <td>₹{order.total_amount}</td>

        <td>{order.return_status}</td>

        <td>
                    {order.return_status === 'Requested' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleReturnAction(order.id, 'approve')
                          }
                        >
                          Approve
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleReturnAction(order.id, 'reject')
                          }
                        >
                          Reject
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteReturn(order.id)}
                        >
                          Delete
                        </button>
                      </>
                    )}

                    {order.return_status === 'Approved' && (
                      <button
                        type="button"
                        onClick={() =>
                          handleReturnAction(order.id, 'complete')
                        }
                      >
                        Complete
                      </button>
                    )}

                    {order.return_status === 'Rejected' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteReturn(order.id)}
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    )}
  </div>
)}     
{/* OFFERS & DISCOUNTS SECTION */}
{activeTab === 'Offers & Discounts' && (
  <div className="admin-panel">
    <h2>Offers & Discounts Management</h2>
    <p>Create and manage product-specific discounts.</p>

    <div className="admin-toolbar">
      <input
        type="text"
        placeholder="Search offers or products..."
        value={offerSearch}
        onChange={(e) => {
          setOfferSearch(e.target.value);
          setOfferPage(1);
        }}
      />

      <button
        type="button"
        onClick={() => {
          setOfferSearch('');
          setOfferPage(1);
        }}
      >
        Clear
      </button>

      <button
        type="button"
        className="admin-action-button"
        onClick={() => {
          resetOfferForm();
          setShowOfferForm(true);
        }}
      >
        + Create Offer
      </button>
    </div>

    {offerError && (
      <p style={{ color: 'red' }}>{offerError}</p>
    )}

    {showOfferForm && (
      <form className="admin-form" onSubmit={saveOffer}>
        <h3>{editingOffer ? 'Edit Offer' : 'Create New Offer'}</h3>

        <label>
          Offer Name *
          <input
            type="text"
            value={offerName}
            onChange={(e) => setOfferName(e.target.value)}
            placeholder="Example: Rose Special Offer"
            required
          />
        </label>

        <label>
          Select Product *
          <select
            value={offerProduct}
            onChange={(e) => setOfferProduct(e.target.value)}
            required
          >
            <option value="">Select Product</option>
            {offerProducts.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Discount Type *
          <select
            value={offerDiscountType}
            onChange={(e) => setOfferDiscountType(e.target.value)}
          >
            <option value="Percentage">Percentage</option>
            <option value="Fixed">Fixed Amount</option>
          </select>
        </label>

        <label>
          Discount Value *
          <input
            type="number"
            min="0.01"
            step="0.01"
            max={offerDiscountType === 'Percentage' ? '100' : undefined}
            value={offerDiscountValue}
            onChange={(e) => setOfferDiscountValue(e.target.value)}
            required
          />
        </label>

        <label>
          Valid From *
          <input
            type="datetime-local"
            value={offerValidFrom}
            onChange={(e) => setOfferValidFrom(e.target.value)}
            required
          />
        </label>

        <label>
          Valid Until *
          <input
            type="datetime-local"
            value={offerValidUntil}
            onChange={(e) => setOfferValidUntil(e.target.value)}
            required
          />
        </label>

        <label>
          <input
            type="checkbox"
            checked={offerIsActive}
            onChange={(e) => setOfferIsActive(e.target.checked)}
          />
          Active Offer
        </label>

        <div style={{ marginTop: '15px' }}>
          <button
            type="submit"
            className="admin-action-button"
          >
            {editingOffer ? 'Update Offer' : 'Save Offer'}
          </button>

          <button
            type="button"
            onClick={resetOfferForm}
            style={{ marginLeft: '10px' }}
          >
            Cancel
          </button>
        </div>
      </form>
    )}

    <h3 style={{ marginTop: '25px' }}>All Offers</h3>

    {offerLoading ? (
      <p>Loading offers...</p>
    ) : (
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Offer Name</th>
              <th>Product</th>
              <th>Discount</th>
              <th>Valid From</th>
              <th>Valid Until</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {offers.length === 0 ? (
              <tr>
                <td colSpan="8">No offers found.</td>
              </tr>
            ) : (
              offers.map((offer) => (
                <tr key={offer.id}>
                  <td>{offer.id}</td>
                  <td>{offer.name}</td>
                  <td>{offer.product_name}</td>
                  <td>
                    {offer.discount_type === 'Percentage'
                      ? `${offer.discount_value}%`
                      : `₹${offer.discount_value}`}
                  </td>
                  <td>
                    {new Date(offer.valid_from).toLocaleString()}
                  </td>
                  <td>
                    {new Date(offer.valid_until).toLocaleString()}
                  </td>
                  <td>
                    {offer.is_active ? 'Active' : 'Inactive'}
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => editOffer(offer)}
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleOfferStatus(offer)}
                      style={{ marginLeft: '5px' }}
                    >
                      {offer.is_active ? 'Deactivate' : 'Activate'}
                    </button>

                    <button
                      type="button"
                      onClick={() => deleteOffer(offer.id)}
                      style={{ marginLeft: '5px' }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    )}

    <div style={{
      display: 'flex',
      gap: '12px',
      alignItems: 'center',
      marginTop: '20px'
    }}>
      <button
        disabled={offerPage <= 1}
        onClick={() => setOfferPage((page) => page - 1)}
      >
        Previous
      </button>

      <span>
        Page {offerPage} of {Math.max(1, Math.ceil(offerCount / 6))}
      </span>

      <button
        disabled={
          offerPage >= Math.ceil(offerCount / 6) ||
          offerCount === 0
        }
        onClick={() => setOfferPage((page) => page + 1)}
      >
        Next
      </button>
    </div>
  </div>
)}
{/* COUPONS SECTION */}
{activeTab === 'Coupons' && (
  <div className="admin-panel">
    <h2>Coupons Management</h2>
    <p>Create and manage promotional coupon codes.</p>

    <button
      type="button"
      onClick={() => {
        resetCouponForm();
        setShowCouponForm(true);
      }}
    >
      Create New Coupon
    </button>

    {couponError && (
      <p style={{ color: 'red' }}>{couponError}</p>
    )}

    {showCouponForm && (
      <div className="admin-panel coupon-form-panel">
        <h3>
          {editingCoupon ? 'Edit Coupon' : 'Create Coupon'}
        </h3>

        <label>Coupon Code *</label>
        <input
          type="text"
          value={couponCode}
          onChange={(e) => setCouponCode(e.target.value)}
          placeholder="Example: ELORIA10"
        />

        <label>Discount Type *</label>
        <select
          value={couponDiscountType}
          onChange={(e) => setCouponDiscountType(e.target.value)}
        >
          <option value="Percentage">Percentage</option>
          <option value="Fixed">Fixed Amount</option>
        </select>

        <label>Discount Value *</label>
        <input
          type="number"
          min="0.01"
          step="0.01"
          value={couponDiscountValue}
          onChange={(e) => setCouponDiscountValue(e.target.value)}
        />

        <label>Minimum Order Amount</label>
        <input
          type="number"
          min="0"
          step="0.01"
          value={couponMinimumAmount}
          onChange={(e) => setCouponMinimumAmount(e.target.value)}
        />

        <label>Maximum Discount (optional)</label>
        <input
          type="number"
          min="0"
          step="0.01"
          value={couponMaximumDiscount}
          onChange={(e) => setCouponMaximumDiscount(e.target.value)}
        />

        <label>Valid From *</label>
        <input
          type="datetime-local"
          value={couponValidFrom}
          onChange={(e) => setCouponValidFrom(e.target.value)}
        />

        <label>Valid Until *</label>
        <input
          type="datetime-local"
          value={couponValidUntil}
          onChange={(e) => setCouponValidUntil(e.target.value)}
        />

        <label>Usage Limit (optional)</label>
        <input
          type="number"
          min="1"
          value={couponUsageLimit}
          onChange={(e) => setCouponUsageLimit(e.target.value)}
        />

        <label>
          <input
            type="checkbox"
            checked={couponIsActive}
            onChange={(e) => setCouponIsActive(e.target.checked)}
          />
          Active Coupon
        </label>

        <div style={{ marginTop: '15px' }}>
          <button type="button" onClick={saveCoupon}>
            {editingCoupon ? 'Update Coupon' : 'Save Coupon'}
          </button>

          <button
            type="button"
            onClick={resetCouponForm}
            style={{ marginLeft: '10px' }}
          >
            Cancel
          </button>
        </div>
      </div>
    )}

    <h3 style={{ marginTop: '25px' }}>All Coupons</h3>

    {couponLoading ? (
      <p>Loading coupons...</p>
    ) : coupons.length === 0 ? (
      <p>No coupons available.</p>
    ) : (
      <div style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Code</th>
              <th>Discount</th>
              <th>Minimum Order</th>
              <th>Usage</th>
              <th>Valid Until</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>
            {coupons.map((coupon) => (
              <tr key={coupon.id}>
                <td>{coupon.code}</td>
                <td>
                  {coupon.discount_type === 'Percentage'
                    ? `${coupon.discount_value}%`
                    : `₹${coupon.discount_value}`}
                </td>
                <td>₹{coupon.minimum_order_amount}</td>
                <td>
                  {coupon.used_count}
                  {' / '}
                  {coupon.usage_limit ?? 'Unlimited'}
                </td>
                <td>
                  {new Date(coupon.valid_until).toLocaleDateString()}
                </td>
                <td>
                  {coupon.is_active ? 'Active' : 'Inactive'}
                </td>
                <td>
                  <button
                    type="button"
                    onClick={() => editCoupon(coupon)}
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteCoupon(coupon.id)}
                    style={{ marginLeft: '5px' }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>
)}
     
         {/* ORDER DETAILS MODAL */}
{selectedOrder && (
  <div className="order-modal-overlay">
    <div className="order-modal">

      <h2>Order Details</h2>

      <button
        type="button"
        onClick={() => setSelectedOrder(null)}
        className="order-modal-close"
      >
        ✕
      </button>

      <p><strong>Order ID:</strong> #{selectedOrder.id}</p>
      <p><strong>Customer:</strong> {selectedOrder.user_name || selectedOrder.user}</p>
      <p><strong>Email:</strong> {selectedOrder.user_email || '-'}</p>
      <p><strong>Address:</strong> {selectedOrder.address || '-'}</p>
      <p><strong>Payment Method:</strong> {selectedOrder.payment_method || '-'}</p>
      <p><strong>Payment Status:</strong> {selectedOrder.payment_status || '-'}</p>
      <p><strong>Order Status:</strong> {selectedOrder.status}</p>
      <p>
        <strong>Order Date:</strong>{' '}
        {new Date(selectedOrder.created_at).toLocaleString()}
      </p>

      <h3>Products</h3>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Quantity</th>
              <th>Price</th>
            </tr>
          </thead>

          <tbody>
            {selectedOrder.items?.map((item, index) => (
              <tr key={index}>
                <td>{item.product_name || `Product #${item.product}`}</td>
                <td>{item.quantity}</td>
                <td>
  ₹{item.price ?? item.product_price ?? item.unit_price ?? '-'}
</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>
        Total Amount: ₹{selectedOrder.total_amount}
      </h3>

      <button
        type="button"
        onClick={() => setSelectedOrder(null)}
      >
        Close
      </button>

    </div>
  </div>
)}         
        {/* REVIEWS MANAGEMENT */}
{activeTab === 'Reviews' && (
  <div className="admin-panel">

    <h2>Customer Product Reviews</h2>

    <div className="admin-toolbar">

      <input
        type="text"
        placeholder="Search customer, product or review..."
        value={reviewSearch}
        onChange={(e) => {
          setReviewSearch(e.target.value);
          setReviewPage(1);
        }}
      />

      <button
        type="button"
        onClick={() => {
          setReviewSearch('');
          setReviewPage(1);
        }}
      >
        Clear
      </button>

    </div>

    {reviewError && (
      <p style={{ color: 'red' }}>{reviewError}</p>
    )}

    {reviewLoading ? (
      <p>Loading reviews...</p>
    ) : (
      <div className="admin-table-wrap">

        <table className="admin-table">

          <thead>
            <tr>
              <th>ID</th>
              <th>Customer</th>
              <th>Product</th>
              <th>Rating</th>
              <th>Review</th>
              <th>Date</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>

            {reviews.length === 0 ? (
              <tr>
                <td colSpan="7">
                  No customer reviews found.
                </td>
              </tr>
            ) : (
              reviews.map((review) => (
                <tr key={review.id}>

                  <td>{review.id}</td>

                  <td>
                    {review.user_name || `User #${review.user}`}
                  </td>

                  <td>
                    {review.product_name || `Product #${review.product}`}
                  </td>

                  <td>
                    <span style={{ color: '#b58a35' }}>
                      {'★'.repeat(review.rating)}
                      {'☆'.repeat(5 - review.rating)}
                    </span>
                  </td>

                  <td>{review.review}</td>

                  <td>
                    {new Date(
                      review.created_at
                    ).toLocaleDateString()}
                  </td>

                  <td>
                    <button
                      type="button"
                      onClick={() => deleteReview(review.id)}
                    >
                      Delete
                    </button>
                  </td>

                </tr>
              ))
            )}

          </tbody>

        </table>

      </div>
    )}

    <div style={{
      display: 'flex',
      gap: '12px',
      alignItems: 'center',
      marginTop: '20px'
    }}>

      <button
        disabled={reviewPage <= 1}
        onClick={() => setReviewPage((page) => page - 1)}
      >
        Previous
      </button>

      <span>
        Page {reviewPage} of{' '}
        {Math.max(1, Math.ceil(reviewCount / 6))}
      </span>

      <button
        disabled={
          reviewPage >= Math.ceil(reviewCount / 6) ||
          reviewCount === 0
        }
        onClick={() => setReviewPage((page) => page + 1)}
      >
        Next
      </button>

    </div>

  </div>
)}
       
{/* CUSTOMERS MANAGEMENT */}
{activeTab === 'Customers' && (
  <div className="admin-panel">
    <h2>Customer Management</h2>
    <p>View customer accounts and manage access.</p>

    <div className="admin-toolbar">
      <input
        type="text"
        placeholder="Search customers..."
        value={customerSearch}
        onChange={(e) => {
          setCustomerSearch(e.target.value);
          setCustomerPage(1);
        }}
      />

      <button
        type="button"
        onClick={() => {
          setCustomerSearch('');
          setCustomerPage(1);
        }}
      >
        Clear
      </button>
    </div>

    {customerError && (
      <p style={{ color: 'red' }}>{customerError}</p>
    )}

    {customerLoading ? (
      <p>Loading customers...</p>
    ) : (
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Username</th>
              <th>Name</th>
              <th>Email</th>
              <th>Phone</th>
              <th>Joined</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            {customers.length === 0 ? (
              <tr>
                <td colSpan="8">No customers found.</td>
              </tr>
            ) : (
              customers.map((customer) => (
                <tr key={customer.id}>
                  <td>{customer.id}</td>
                  <td>{customer.username}</td>
                  <td>
                    {`${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '-'}
                  </td>
                  <td>{customer.email}</td>
                  <td>{customer.phone_number || '-'}</td>
                  <td>
                    {new Date(customer.date_joined).toLocaleDateString()}
                  </td>
                  <td>
                    {customer.is_blocked ? 'Blocked' : 'Active'}
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => toggleCustomerBlock(customer)}
                    >
                      {customer.is_blocked ? 'Unblock' : 'Block'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    )}

    <div style={{
      display: 'flex',
      gap: '12px',
      alignItems: 'center',
      marginTop: '20px'
    }}>
      <button
        disabled={customerPage <= 1}
        onClick={() => setCustomerPage((page) => page - 1)}
      >
        Previous
      </button>

      <span>
        Page {customerPage} of {Math.max(1, Math.ceil(customerCount / 6))}
      </span>

      <button
        disabled={
          customerPage >= Math.ceil(customerCount / 6) ||
          customerCount === 0
        }
        onClick={() => setCustomerPage((page) => page + 1)}
      >
        Next
      </button>
    </div>
  </div>
)}

                {/* SALES REPORT */}
        {activeTab === 'Sales Report' && (
          <div className="admin-panel">
            <h2>Sales Report</h2>

            <div className="admin-toolbar">
              <label>
                Report Period
                <select
                  value={salesPeriod}
                  onChange={e => setSalesPeriod(e.target.value)}
                >
                  <option value="daily">Daily</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>

              <label>
                Start Date
                <input
                  type="date"
                  value={salesStartDate}
                  onChange={e => setSalesStartDate(e.target.value)}
                />
              </label>

              <label>
                End Date
                <input
                  type="date"
                  value={salesEndDate}
                  onChange={e => setSalesEndDate(e.target.value)}
                />
              </label>

              <button
                type="button"
                onClick={() => {
                  setSalesStartDate('');
                  setSalesEndDate('');
                }}
              >
                Clear Dates
              </button>

              <button
                type="button"
                onClick={downloadSalesCSV}
              >
                Download CSV
              </button>
            </div>

            {salesError && <p style={{ color: 'red' }}>{salesError}</p>}

            {salesLoading ? (
              <p>Loading sales report...</p>
            ) : salesReport && (
              <>
                <div className="admin-stats-grid">
                  <div className="admin-stat-card">
                    <span>Total Revenue</span>
                    <h2>₹{salesReport.total_revenue ?? 0}</h2>
                  </div>

                  <div className="admin-stat-card">
                    <span>Total Orders</span>
                    <h2>{salesReport.total_orders ?? 0}</h2>
                  </div>

                  <div className="admin-stat-card">
                    <span>Revenue Orders</span>
                    <h2>{salesReport.revenue_orders ?? 0}</h2>
                  </div>

                  <div className="admin-stat-card">
                    <span>Pending Orders</span>
                    <h2>{salesReport.pending_orders ?? 0}</h2>
                  </div>

                  <div className="admin-stat-card">
                    <span>Delivered Orders</span>
                    <h2>{salesReport.delivered_orders ?? 0}</h2>
                  </div>

                  <div className="admin-stat-card">
                    <span>Cancelled Orders</span>
                    <h2>{salesReport.cancelled_orders ?? 0}</h2>
                  </div>
                </div>
<div className="sales-chart-section">
  <h3>Revenue Overview</h3>

  <div className="sales-chart">
    <ResponsiveContainer width="100%" height={320}>
      <BarChart
        data={salesReport.sales || []}
        margin={{ top: 20, right: 20, left: 10, bottom: 10 }}
      >
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="period" />
        <YAxis />
        <Tooltip
          formatter={(value) => [
            `₹${Number(value).toLocaleString('en-IN')}`,
            'Revenue',
          ]}
        />
        <Bar
          dataKey="revenue"
          fill="#713b4c"
          radius={[5, 5, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  </div>
</div>
                <h3>Sales Details</h3>

                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Period</th>
                        <th>Orders</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {salesReport.sales?.length ? (
                        salesReport.sales.map((item, index) => (
                          <tr key={index}>
                            <td>
                              {item.date || item.month || item.period || '-'}
                            </td>
                            <td>{item.orders_count ?? 0}</td>
                            <td>₹{item.revenue ?? 0}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="3">No sales data found.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

       
  {/* MY PROFILE */}
{activeTab === 'My Profile' && (
  <div className="admin-panel">
    <h2>My Profile</h2>

    {settingsError && (
      <p style={{ color: 'red' }}>{settingsError}</p>
    )}

    {settingsMessage && (
      <p style={{ color: 'green' }}>{settingsMessage}</p>
    )}

    {settingsLoading ? (
      <p>Loading profile...</p>
    ) : (
      <>
        {/* PROFILE PHOTO */}
        <div className="admin-profile-photo">
          {photoPreview ? (
            <img
              src={photoPreview}
              alt="Administrator profile"
              className="admin-profile-image"
            />
          ) : (
            <div className="admin-profile-no-image">
              No photo uploaded
            </div>
          )}

          <input
            type="file"
            accept="image/*"
            onChange={handlePhotoChange}
          />

          <button
            type="button"
            onClick={uploadProfilePhoto}
            disabled={photoSaving || !selectedPhoto}
          >
            {photoSaving ? 'Uploading...' : 'Upload Photo'}
          </button>
        </div>

        {/* ADMINISTRATOR INFORMATION */}
        <form className="admin-form" onSubmit={saveStoreSettings}>
          <h3>Administrator Information</h3>

          <label>
            First Name
            <input
              value={storeSettings.admin.first_name}
              onChange={e => updateAdminSetting('first_name', e.target.value)}
            />
          </label>

          <label>
            Last Name
            <input
              value={storeSettings.admin.last_name}
              onChange={e => updateAdminSetting('last_name', e.target.value)}
            />
          </label>

          <label>
            Email
            <input
              type="email"
              value={storeSettings.admin.email}
              onChange={e => updateAdminSetting('email', e.target.value)}
              required
            />
          </label>

          <button
            type="submit"
            className="admin-action-button"
            disabled={settingsSaving}
          >
            {settingsSaving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </>
    )}
  </div>
)}


      </main>
    </div>
  );
}

export default AdminPage;
