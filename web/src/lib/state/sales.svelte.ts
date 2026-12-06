import type { ProductItem } from '../data/products';

export interface BagEntry {
	product: ProductItem;
	quantity: number;
}

export interface ProductOrder {
	id: string;
	items: BagEntry[];
	total: number;
	address: string;
	paymentMethod: 'pay_now' | 'cod';
	placedAt: string;
}

class SalesStore {
	bag = $state<BagEntry[]>([]);
	orders = $state<ProductOrder[]>([]);

	totalCount = $derived(this.bag.reduce((sum, entry) => sum + entry.quantity, 0));
	totalPrice = $derived(
		this.bag.reduce((sum, entry) => sum + entry.product.price * entry.quantity, 0)
	);

	getQuantity(productId: string): number {
		return this.bag.find((e) => e.product.id === productId)?.quantity ?? 0;
	}

	add(product: ProductItem) {
		const existing = this.bag.find((e) => e.product.id === product.id);
		if (existing) {
			existing.quantity += 1;
		} else {
			this.bag.push({ product, quantity: 1 });
		}
	}

	decrement(productId: string) {
		const idx = this.bag.findIndex((e) => e.product.id === productId);
		if (idx === -1) return;
		if (this.bag[idx].quantity > 1) {
			this.bag[idx].quantity -= 1;
		} else {
			this.bag.splice(idx, 1);
		}
	}

	remove(productId: string) {
		this.bag = this.bag.filter((e) => e.product.id !== productId);
	}

	placeOrder(address: string, paymentMethod: 'pay_now' | 'cod'): ProductOrder {
		const order: ProductOrder = {
			id: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
			items: this.bag.map((entry) => ({ ...entry })),
			total: this.totalPrice,
			address,
			paymentMethod,
			placedAt: new Date().toLocaleDateString('en-IN', {
				month: 'short',
				day: 'numeric',
				year: 'numeric'
			})
		};
		this.orders = [order, ...this.orders];
		this.bag = [];
		return order;
	}
}

export const sales = new SalesStore();