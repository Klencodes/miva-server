// services/InvoiceService.js
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Inventory = require('../models/Inventory');
const CustomerService = require('./Customer');
const { Branch } = require('../models/Entity');
const { logActivity, ActivityActions } = require('../utils/activityLogger');

class InvoiceService {
  /**
   * Format number to 2 decimal places
   */
  formatCurrency(value) {
    if (value === undefined || value === null || isNaN(value)) return 0;
    return Math.round(value * 100) / 100;
  }


/**
 * Get all invoices with pagination and filtering
 */
async getInvoices(entityId, filters = {}, page = 1, limit = 10) {
  try {
    if (!entityId) {
      throw new Error('ENTITY_ID_REQUIRED');
    }

    const skip = (page - 1) * limit;
    const query = { entity_id: entityId };

    // Branch filter - optional
    if (filters.branch_id) {
      query.branch_id = filters.branch_id;
    }

    // Search filter
    if (filters.search) {
      query.$or = [
        { number: { $regex: filters.search, $options: 'i' } },
        { 'customer.name': { $regex: filters.search, $options: 'i' } },
        { 'customer.email': { $regex: filters.search, $options: 'i' } },
        { 'customer.phone': { $regex: filters.search, $options: 'i' } },
      ];
    }

    // Status filter
    if (filters.status) {
      query.status = filters.status;
    }

    // Payment status filter
    if (filters.payment_status) {
      query.payment_status = filters.payment_status;
    }

    // Date range
    if (filters.date_from) {
      query.date = { ...query.date, $gte: new Date(filters.date_from) };
    }
    if (filters.date_to) {
      query.date = { ...query.date, $lte: new Date(filters.date_to) };
    }

    // Customer filter
    if (filters.customer) {
      query['customer.name'] = { $regex: filters.customer, $options: 'i' };
    }

    // Total range
    if (filters.min_total) {
      query.total = { ...query.total, $gte: parseFloat(filters.min_total) };
    }
    if (filters.max_total) {
      query.total = { ...query.total, $lte: parseFloat(filters.max_total) };
    }

    const [invoices, total] = await Promise.all([
      Invoice.find(query)
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Invoice.countDocuments(query),
    ]);
    
    // Format currency values and fetch branch data for each invoice
    const formattedInvoices = await Promise.all(invoices.map(async (invoice) => {
      const branchData = await Branch.findOne({ id: invoice.branch_id });
      
      return {
        ...invoice,
        total: this.formatCurrency(invoice.total || 0),
        branch: branchData,
        subtotal: this.formatCurrency(invoice.subtotal || 0),
        discount_total: this.formatCurrency(invoice.discount_total || 0),
        vat: this.formatCurrency(invoice.vat || 0),
        nhil: this.formatCurrency(invoice.nhil || 0),
        getfund: this.formatCurrency(invoice.getfund || 0),
        covid_levy: this.formatCurrency(invoice.covid_levy || 0),
        amount_paid: this.formatCurrency(invoice.amount_paid || 0),
        remaining_balance: this.formatCurrency((invoice.total || 0) - (invoice.amount_paid || 0)),
        items: invoice.items?.map(item => ({
          ...item,
          price: this.formatCurrency(item.price || 0),
          cost: this.formatCurrency(item.cost || 0),
        })) || [],
      };
    }));

    return {
      invoices: formattedInvoices,
      count: total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  } catch (error) {
    console.error('Error getting invoices:', error);
    throw error;
  }
}

/**
 * Get a customer's issued invoices and payment history within an entity.
 */
async getCustomerLedger(entityId, customerName, branchId = null, page = 1, limit = 20) {
  if (!entityId) {
    throw new Error('ENTITY_ID_REQUIRED');
  }

  const query = {
    entity_id: entityId,
    'customer.name': customerName,
    status: 'invoiced',
  };
  if (branchId) query.branch_id = branchId;

  const skip = (page - 1) * limit;
  const [invoices, count, summaries] = await Promise.all([
    Invoice.find(query).sort({ date: -1 }).skip(skip).limit(limit).lean(),
    Invoice.countDocuments(query),
    Invoice.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          total_invoiced: { $sum: '$total' },
          total_paid: { $sum: { $ifNull: ['$amount_paid', 0] } },
          total_owing: {
            $sum: {
              $max: [
                { $subtract: ['$total', { $ifNull: ['$amount_paid', 0] }] },
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const summary = summaries[0] || { total_invoiced: 0, total_paid: 0, total_owing: 0 };
  return {
    summary: {
      invoice_count: count,
      total_invoiced: this.formatCurrency(summary.total_invoiced || 0),
      total_paid: this.formatCurrency(summary.total_paid || 0),
      total_owing: this.formatCurrency(summary.total_owing || 0),
    },
    invoices: invoices.map((invoice) => ({
      ...invoice,
      total: this.formatCurrency(invoice.total || 0),
      amount_paid: this.formatCurrency(invoice.amount_paid || 0),
      remaining_balance: this.formatCurrency((invoice.total || 0) - (invoice.amount_paid || 0)),
      payments: (invoice.payments || []).slice().sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0)),
    })),
    count,
    page,
    limit,
    totalPages: Math.ceil(count / limit),
  };
}

  /**
   * Get invoice by ID
   */
  async getInvoiceById(entityId, id) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoice = await Invoice.findOne({ entity_id: entityId, id });
      if (!invoice) {
        throw new Error('INVOICE_NOT_FOUND');
      }
      const branchData = await Branch.findOne({ id: invoice.branch_id });
      const formatted = invoice.toObject ? invoice.toObject() : invoice;
      formatted.total = this.formatCurrency(formatted.total || 0);
      formatted.subtotal = this.formatCurrency(formatted.subtotal || 0);
      formatted.discount_total = this.formatCurrency(formatted.discount_total || 0);
      formatted.vat = this.formatCurrency(formatted.vat || 0);
      formatted.nhil = this.formatCurrency(formatted.nhil || 0);
      formatted.getfund = this.formatCurrency(formatted.getfund || 0);
      formatted.covid_levy = this.formatCurrency(formatted.covid_levy || 0);
      formatted.amount_paid = this.formatCurrency(formatted.amount_paid || 0);
      formatted.remaining_balance = this.formatCurrency((formatted.total || 0) - (formatted.amount_paid || 0));
      formatted.branch = branchData;
      if (formatted.items) {
        formatted.items = formatted.items.map(item => ({
          ...item,
          price: this.formatCurrency(item.price || 0),
          cost: this.formatCurrency(item.cost || 0),
        }));
      }

      return formatted;
    } catch (error) {
      console.error('Error getting invoice:', error);
      throw error;
    }
  }

    /**
     * Get next invoice number
     */
    async getNextInvoiceNumber(entityId) {
      try {
        if (!entityId) {
          throw new Error('ENTITY_ID_REQUIRED');
        }

        const lastInvoice = await Invoice.findOne({ entity_id: entityId })
          .sort({ created_at: -1 });

        let nextNumber = 'INV-0001';
        
        if (lastInvoice) {
          const numPart = parseInt(lastInvoice.number.split('-')[1]) || 0;
          const nextNum = numPart + 1;
          nextNumber = `INV-${String(nextNum).padStart(4, '0')}`;
        }

        return { next_number: nextNumber };
      } catch (error) {
        console.error('Error getting next invoice number:', error);
        throw error;
      }
    }

  /**
   * Create invoice
   */
  async createInvoice(entityId, data, user) {
    const changedInventory = [];
    let invoice;
    let invoiceSaved = false;
    let walletTransaction = null;
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      if (!data.branch_id) {
        throw new Error('BRANCH_ID_REQUIRED');
      }

      if (!data.customer || !data.customer.name) {
        throw new Error('CUSTOMER_NAME_REQUIRED');
      }

      if (!data.items || data.items.length === 0) {
        throw new Error('ITEMS_REQUIRED');
      }

      const invoiceStatus = data.status || 'proforma';
      const walletAmount = this.formatCurrency(Number(data.wallet_amount || 0));
      if (!Number.isFinite(walletAmount) || walletAmount < 0) throw new Error('INVALID_PAYMENT_AMOUNT');
      if (walletAmount > 0 && invoiceStatus !== 'invoiced') throw new Error('WALLET_NOT_ALLOWED_ON_DRAFT');
      if (walletAmount > 0 && !data.customer_id) throw new Error('CUSTOMER_WALLET_REQUIRED');

      const subtotal = data.items.reduce((sum, item) => sum + this.formatCurrency(Number(item.price || 0)) * Number(item.quantity || 0), 0);
      const discountType = data.discount_type || 'percentage';
      const discountRate = Number(data.discount_rate || 0);
      if (discountRate < 0 || (discountType === 'percentage' && discountRate > 100) || (discountType === 'fixed' && discountRate > subtotal)) {
        throw new Error('INVALID_DISCOUNT');
      }
      const discountTotal = discountType === 'percentage' ? subtotal * discountRate / 100 : discountRate;
      const taxableAmount = subtotal - discountTotal;
      const expectedTotal = this.formatCurrency(
        taxableAmount
          + (data.vat_enabled ? taxableAmount * Number(data.vat_rate || data.vat || 0) / 100 : 0)
          + (data.nhil_enabled ? taxableAmount * Number(data.nhil_rate || 0) / 100 : 0)
          + (data.getfund_enabled ? taxableAmount * Number(data.getfund_rate || 0) / 100 : 0)
          + (data.covid_levy_enabled ? taxableAmount * Number(data.covid_levy_rate || 0) / 100 : 0),
      );

      const paymentInputs = (Array.isArray(data.payments) ? data.payments : []).map((payment) => ({
        ...payment,
        amount: this.formatCurrency(Number(payment.amount || 0)),
      })).filter((payment) => payment.amount > 0);
      if (paymentInputs.some((payment) => !['Cash', 'MoMo', 'Bank', 'Credit'].includes(payment.method))) {
        throw new Error('INVALID_PAYMENT_METHOD');
      }
      const otherPaymentsTotal = paymentInputs.reduce((sum, payment) => sum + payment.amount, 0);
      if (otherPaymentsTotal + walletAmount > expectedTotal) throw new Error('PAYMENT_EXCEEDS_BALANCE');

      // Validate items
      for (const item of data.items) {
        if (!item.name || !item.price || !item.quantity) {
          throw new Error('INVALID_ITEM_DATA');
        }
        item.price = this.formatCurrency(item.price);
        item.cost = this.formatCurrency(item.cost || 0);
      }

      // Decrement inventory stock after validating invoice items.
      for (const item of data.items) {
        const inventoryItem = await Inventory.findOne({ entity_id: entityId, branch_id: data.branch_id, id: item.id });
        if (inventoryItem) {
          if (inventoryItem.quantity < item.quantity) {
            throw new Error('INSUFFICIENT_STOCK');
          }
          inventoryItem.quantity -= item.quantity;
          inventoryItem.updated_by = user?.id || 'system';
          changedInventory.push({ inventoryItem, quantity: item.quantity });
          await inventoryItem.save();
        }
      }

      invoice = new Invoice({
        entity_id: entityId,
        branch_id: data.branch_id,
        number: data.number || (await this.getNextInvoiceNumber(entityId)).next_number,
        date: data.date || new Date(),
        due_date: data.due_date,
        customer: data.customer,
        customer_id: data.customer_id || undefined,
        items: data.items,
        discount_type: data.discount_type || 'percentage',
        discount_rate: data.discount_rate || 0,
        vat_enabled: data.vat_enabled || false,
        vat_rate: data.vat_rate || data.vat || 0,
        nhil_enabled: data.nhil_enabled || false,
        nhil_rate: data.nhil_rate || 0,
        getfund_enabled: data.getfund_enabled || false,
        getfund_rate: data.getfund_rate || 0,
        covid_levy_enabled: data.covid_levy_enabled || false,
        covid_levy_rate: data.covid_levy_rate || 0,
        notes: data.notes,
        terms: data.terms,
        currency: data.currency || 'GHS',
        status: invoiceStatus,
        payments: [],
        amount_paid: otherPaymentsTotal + walletAmount,
        created_by: user?.id || 'system',
        updated_by: user?.id || 'system',
      });

      const paymentRecords = paymentInputs.map((payment) => new Payment({
        entity_id: entityId,
        invoice_id: invoice.id,
        amount: payment.amount,
        method: payment.method,
        reference: payment.reference,
        bank_branch: payment.bank_branch,
        date: payment.date || new Date(),
        notes: payment.notes,
        created_by: user?.id || 'system',
        updated_by: user?.id || 'system',
      }));

      if (walletAmount > 0) {
        paymentRecords.push(new Payment({
          entity_id: entityId,
          invoice_id: invoice.id,
          amount: walletAmount,
          method: 'Wallet',
          reference: `WALLET-${invoice.number}`,
          date: new Date(),
          notes: `Applied from customer wallet to invoice ${invoice.number}`,
          created_by: user?.id || 'system',
          updated_by: user?.id || 'system',
        }));
      }

      invoice.payments = paymentRecords.map((payment) => ({
        payment_id: payment.id,
        amount: payment.amount,
        method: payment.method,
        reference: payment.reference,
        bank_branch: payment.bank_branch,
        date: payment.date,
        notes: payment.notes,
      }));

      if (walletAmount > 0) {
        walletTransaction = await CustomerService.spendWallet(
          entityId,
          data.customer_id,
          walletAmount,
          invoice,
          user,
        );
      }

      await invoice.save();
      invoiceSaved = true;

      if (paymentRecords.length) {
        await Payment.insertMany(paymentRecords);
      }

      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVOICE_CREATED || 'invoice_created',
        description: `Invoice created: ${invoice.number}`,
        metadata: {
          invoice_id: invoice.id,
          invoice_number: invoice.number,
          total: invoice.total,
          branch_id: invoice.branch_id,
          customer: data.customer.name,
        },
        status: 'success',
      });

      return this.getInvoiceById(entityId, invoice.id);
    } catch (error) {
      if (invoice) {
        await Payment.deleteMany({ entity_id: entityId, invoice_id: invoice.id }).catch(() => {});
      }
      if (invoiceSaved && invoice) {
        await Invoice.deleteOne({ entity_id: entityId, id: invoice.id }).catch(() => {});
      }
      if (walletTransaction && data.customer_id) {
        await CustomerService.rollbackWalletSpend(data.customer_id, walletTransaction.amount, walletTransaction.id).catch((rollbackError) => {
          console.error('Error restoring customer wallet after invoice failure:', rollbackError);
        });
      }
      for (const { inventoryItem, quantity } of changedInventory) {
        inventoryItem.quantity += quantity;
        await inventoryItem.save().catch((rollbackError) => {
          console.error('Error restoring inventory after invoice failure:', rollbackError);
        });
      }
      console.error('Error creating invoice:', error);
      throw error;
    }
  }

  /**
   * Update invoice
   */
  async updateInvoice(entityId, id, data, user) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoice = await Invoice.findOne({ entity_id: entityId, id });
      if (!invoice) {
        throw new Error('INVOICE_NOT_FOUND');
      }

      if (invoice.status === 'cancelled') {
        throw new Error('INVOICE_CANNOT_BE_MODIFIED');
      }

      if (invoice.payment_status === 'paid' && invoice.status === 'invoiced') {
        const allowedFields = ['notes', 'terms'];
        const requestedUpdates = Object.keys(data);
        const hasDisallowedUpdates = requestedUpdates.some(field => !allowedFields.includes(field));
        if (hasDisallowedUpdates) {
          throw new Error('PAID_INVOICE_CANNOT_BE_MODIFIED');
        }
      }

      // Update fields
      if (data.date) invoice.date = data.date;
      if (data.due_date) invoice.due_date = data.due_date;
      if (data.customer) invoice.customer = { ...invoice.customer, ...data.customer };
      if (data.items) {
        for (const oldItem of invoice.items || []) {
          const inventoryItem = await Inventory.findOne({ entity_id: entityId, branch_id: invoice.branch_id, id: oldItem.id });
          if (inventoryItem) {
            inventoryItem.quantity += oldItem.quantity;
            inventoryItem.updated_by = user?.id || 'system';
            await inventoryItem.save();
          }
        }
        for (const newItem of data.items) {
          const inventoryItem = await Inventory.findOne({ entity_id: entityId, branch_id: data.branch_id || invoice.branch_id, id: newItem.id });
          if (inventoryItem) {
            if (inventoryItem.quantity < newItem.quantity) throw new Error('INSUFFICIENT_STOCK');
            inventoryItem.quantity -= newItem.quantity;
            inventoryItem.updated_by = user?.id || 'system';
            await inventoryItem.save();
          }
        }
      }
      if (data.discount_type) invoice.discount_type = data.discount_type;
      if (data.discount_rate !== undefined) invoice.discount_rate = data.discount_rate;
      if (data.vat_enabled !== undefined) invoice.vat_enabled = data.vat_enabled;
      if (data.vat_rate !== undefined) invoice.vat_rate = data.vat_rate;
      else if (data.vat !== undefined) invoice.vat_rate = data.vat;
      if (data.nhil_enabled !== undefined) invoice.nhil_enabled = data.nhil_enabled;
      if (data.nhil_rate !== undefined) invoice.nhil_rate = data.nhil_rate;
      if (data.getfund_enabled !== undefined) invoice.getfund_enabled = data.getfund_enabled;
      if (data.getfund_rate !== undefined) invoice.getfund_rate = data.getfund_rate;
      if (data.covid_levy_enabled !== undefined) invoice.covid_levy_enabled = data.covid_levy_enabled;
      if (data.covid_levy_rate !== undefined) invoice.covid_levy_rate = data.covid_levy_rate;
      if (data.notes !== undefined) invoice.notes = data.notes;
      if (data.terms !== undefined) invoice.terms = data.terms;
      if (data.currency) invoice.currency = data.currency;
      
      if (data.status && data.status !== 'cancelled' && invoice.payment_status !== 'paid') {
        invoice.status = data.status;
      }

      invoice.updated_by = user?.id || 'system';
      await invoice.save();

      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVOICE_UPDATED || 'invoice_updated',
        description: `Invoice updated: ${invoice.number}`,
        metadata: {
          invoice_id: invoice.id,
          invoice_number: invoice.number,
          updated_fields: Object.keys(data),
        },
        status: 'success',
      });

      return this.getInvoiceById(entityId, invoice.id);
    } catch (error) {
      console.error('Error updating invoice:', error);
      throw error;
    }
  }


  /**
 * Add payment to invoice
 */
async addPayment(entityId, id, paymentData, user) {
  try {
    if (!entityId) {
      throw new Error('ENTITY_ID_REQUIRED');
    }

    const invoice = await Invoice.findOne({ entity_id: entityId, id });
    if (!invoice) {
      throw new Error('INVOICE_NOT_FOUND');
    }

    if (invoice.status === 'cancelled') {
      throw new Error('INVOICE_CANCELLED');
    }

    if (invoice.payment_status === 'paid') {
      throw new Error('INVOICE_ALREADY_PAID');
    }

    const { amount, method, reference, bank_branch, date, notes } = paymentData;

    if (!amount || amount <= 0) {
      throw new Error('INVALID_PAYMENT_AMOUNT');
    }

    const formattedAmount = this.formatCurrency(amount);
    const remaining = invoice.total - invoice.amount_paid;
    if (formattedAmount > remaining) {
      throw new Error('PAYMENT_EXCEEDS_BALANCE');
    }

    // Create payment record
    const payment = new Payment({
      entity_id: entityId,
      invoice_id: invoice.id,
      amount: formattedAmount,
      method,
      reference,
      bank_branch,
      date: date || new Date(),
      notes,
      created_by: user?.id || 'system',
      updated_by: user?.id || 'system',
    });

    await payment.save();

    // Add payment to invoice using the skip method
    invoice.addPaymentWithSkip({
      payment_id: payment.id,
      amount: formattedAmount,
      method,
      reference,
      bank_branch,
      date: date || new Date(),
      notes,
    });

    invoice.updated_by = user?.id || 'system';
    
    // Save invoice - the _skipRecalculation flag will prevent full recalculation
    await invoice.save();

    // Log activity
    await logActivity({
      user_id: user?.id || null,
      user_name: user?.name || 'system',
      user_role: user?.role || 'system',
      action: ActivityActions.INVOICE_PAYMENT_ADDED || 'invoice_payment_added',
      description: `Payment added to invoice: ${invoice.number}`,
      metadata: {
        invoice_id: invoice.id,
        invoice_number: invoice.number,
        amount: formattedAmount,
        method,
      },
      status: 'success',
    });

    return {
      invoice: await this.getInvoiceById(entityId, invoice.id),
      payment: payment,
    };
  } catch (error) {
    console.error('Error adding payment:', error);
    throw error;
  }
}

  /**
   * Mark invoice as paid
   */
  async markAsPaid(entityId, id, user) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoice = await Invoice.findOne({ entity_id: entityId, id });
      if (!invoice) {
        throw new Error('INVOICE_NOT_FOUND');
      }

      if (invoice.status === 'cancelled') {
        throw new Error('INVOICE_CANCELLED');
      }

      if (invoice.payment_status === 'paid') {
        throw new Error('INVOICE_ALREADY_PAID');
      }

      const remaining = this.formatCurrency(invoice.total - invoice.amount_paid);

      // Create payment record for full amount
      const payment = new Payment({
        entity_id: entityId,
        invoice_id: invoice.id,
        amount: remaining,
        method: 'Credit',
        reference: `PAID-${invoice.number}`,
        date: new Date(),
        notes: 'Full payment via mark as paid',
        created_by: user?.id || 'system',
        updated_by: user?.id || 'system',
      });

      await payment.save();

      // Record and mark the payment
      invoice.addPaymentWithSkip({
        payment_id: payment.id,
        amount: remaining,
        method: 'Credit',
        reference: `PAID-${invoice.number}`,
        date: new Date(),
        notes: 'Full payment via mark as paid',
      });
      invoice.markAsPaid();
      invoice.updated_by = user?.id || 'system';
      await invoice.save();

      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVOICE_MARKED_PAID || 'invoice_marked_paid',
        description: `Invoice marked as paid: ${invoice.number}`,
        metadata: {
          invoice_id: invoice.id,
          invoice_number: invoice.number,
          amount: invoice.total,
        },
        status: 'success',
      });

      return this.getInvoiceById(entityId, invoice.id);
    } catch (error) {
      console.error('Error marking invoice as paid:', error);
      throw error;
    }
  }

  /**
   * Cancel invoice
   */
  async cancelInvoice(entityId, id, user) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoice = await Invoice.findOne({ entity_id: entityId, id });
      if (!invoice) {
        throw new Error('INVOICE_NOT_FOUND');
      }

      if (invoice.status === 'cancelled') {
        await CustomerService.refundWalletForInvoice(entityId, invoice, user);
        return this.getInvoiceById(entityId, invoice.id);
      }

      if (invoice.payment_status === 'paid') {
        throw new Error('PAID_INVOICE_CANNOT_BE_CANCELLED');
      }

      for (const item of invoice.items || []) {
        const inventoryItem = await Inventory.findOne({ entity_id: entityId, branch_id: invoice.branch_id, id: item.id });
        if (inventoryItem) {
          inventoryItem.quantity += item.quantity;
          inventoryItem.updated_by = user?.id || 'system';
          await inventoryItem.save();
        }
      }

      invoice.cancel();
      invoice.updated_by = user?.id || 'system';
      await invoice.save();

      await CustomerService.refundWalletForInvoice(entityId, invoice, user);

      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVOICE_CANCELLED || 'invoice_cancelled',
        description: `Invoice cancelled: ${invoice.number}`,
        metadata: {
          invoice_id: invoice.id,
          invoice_number: invoice.number,
        },
        status: 'success',
      });

      return this.getInvoiceById(entityId, invoice.id);
    } catch (error) {
      console.error('Error cancelling invoice:', error);
      throw error;
    }
  }

  /**
   * Delete invoice
   */
  async deleteInvoice(entityId, id, user) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const invoice = await Invoice.findOne({ entity_id: entityId, id });
      if (!invoice) {
        throw new Error('INVOICE_NOT_FOUND');
      }

      if (invoice.status !== 'proforma' && invoice.status !== 'cancelled') {
        throw new Error('INVOICE_CANNOT_BE_DELETED');
      }

      // Restore inventory quantities
      for (const item of invoice.items || []) {
        const inventoryItem = await Inventory.findOne({ entity_id: entityId, branch_id: invoice.branch_id, id: item.id });
        if (inventoryItem) {
          inventoryItem.quantity += item.quantity;
          inventoryItem.updated_by = user?.id || 'system';
          await inventoryItem.save();
        }
      }

      // Delete associated payments
      await Payment.deleteMany({ invoice_id: invoice.id });
      await invoice.deleteOne();

      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVOICE_DELETED || 'invoice_deleted',
        description: `Invoice deleted: ${invoice.number}`,
        metadata: {
          invoice_id: invoice.id,
          invoice_number: invoice.number,
        },
        status: 'success',
      });

      return { message: 'Invoice deleted successfully' };
    } catch (error) {
      console.error('Error deleting invoice:', error);
      throw error;
    }
  }

  /**
   * Get invoice statistics
   */
  async getInvoiceStats(entityId, branchId = null) {
    try {
      if (!entityId) {
        throw new Error('ENTITY_ID_REQUIRED');
      }

      const matchQuery = { entity_id: entityId };
      if (branchId) {
        matchQuery.branch_id = branchId;
      }

      const stats = await Invoice.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            total_amount: { $sum: '$total' },
            total_paid: { $sum: '$amount_paid' },
          },
        },
      ]);

      const paymentStats = await Invoice.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: '$payment_status',
            count: { $sum: 1 },
            total_amount: { $sum: '$total' },
            total_paid: { $sum: '$amount_paid' },
          },
        },
      ]);

      const totals = await Invoice.aggregate([
        { $match: matchQuery },
        {
          $group: {
            _id: null,
            total_invoices: { $sum: 1 },
            total_amount: { $sum: '$total' },
            total_paid: { $sum: '$amount_paid' },
            total_remaining: { $sum: { $subtract: ['$total', '$amount_paid'] } },
          },
        },
      ]);

      const result = {
        by_status: stats.map(s => ({
          status: s._id,
          count: s.count,
          total_amount: this.formatCurrency(s.total_amount || 0),
          total_paid: this.formatCurrency(s.total_paid || 0),
        })),
        by_payment_status: paymentStats.map(s => ({
          payment_status: s._id,
          count: s.count,
          total_amount: this.formatCurrency(s.total_amount || 0),
          total_paid: this.formatCurrency(s.total_paid || 0),
        })),
        totals: totals[0] ? {
          total_invoices: totals[0].total_invoices || 0,
          total_amount: this.formatCurrency(totals[0].total_amount || 0),
          total_paid: this.formatCurrency(totals[0].total_paid || 0),
          total_remaining: this.formatCurrency(totals[0].total_remaining || 0),
        } : {
          total_invoices: 0,
          total_amount: 0,
          total_paid: 0,
          total_remaining: 0,
        },
      };

      return result;
    } catch (error) {
      console.error('Error getting invoice stats:', error);
      throw error;
    }
  }

  /**
   * Send invoice via email
   */
  async sendInvoice(entityId, id, email, message, user) {
    try {
      const invoice = await this.getInvoiceById(entityId, id);
      
      // Send email logic here
      // This is a placeholder for email integration
      
      // Log activity
      await logActivity({
        user_id: user?.id || null,
        user_name: user?.name || 'system',
        user_role: user?.role || 'system',
        action: ActivityActions.INVOICE_SENT || 'invoice_sent',
        description: `Invoice sent via email: ${invoice.number}`,
        metadata: {
          invoice_id: invoice.id,
          invoice_number: invoice.number,
          sent_to: email || invoice.customer.email,
        },
        status: 'success',
      });

      return {
        success: true,
        message: 'Invoice sent successfully',
        results: {
          invoice_id: invoice.id,
          invoice_number: invoice.number,
          sent_to: email || invoice.customer.email,
          sent_at: new Date().toISOString(),
          invoice: invoice
        }
      };
    } catch (error) {
      console.error('Error sending invoice:', error);
      throw error;
    }
  }
}

module.exports = new InvoiceService();